'use server'
import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { money } from '@/lib/fees'
import { getRazorpayKeys } from '@/lib/online-payments'
import { createOrder, isCheckoutSigned, isKeyId, isTestKey, orderPayments, razorpay, RazorpayRefusal, toPaise, type Checkout, type CheckoutAnswer, type RazorpayPayment } from '@/lib/razorpay'
import { sealSecret } from '@/lib/secret-box'
import { getSchoolName, getSession } from '@/lib/session'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const NO_KEYS = { error: 'Save the Razorpay keys first.' }
const UNREACHABLE = { error: 'Razorpay did not answer. Check the internet connection of the server PC and try again.' }

async function isAdmin() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword
}
const log = (what: string, error: unknown) => console.error(`${what} failed:`, error instanceof Error ? error.message : error)

async function save(changes: Record<string, unknown>, done: string): Promise<ActionOutcome> {
  // Row-level security lets only a super admin match the row.
  const { data, error } = await (await createClient()).from('system_settings').update(changes).not('id', 'is', null).select('id')
  if (error || !data.length) {
    if (error) log('Saving the online payment settings', error)
    return REFUSED
  }
  revalidatePath('/fees', 'layout')
  return { done }
}

export async function saveKeys(form: FormData): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  const keyId = String(form.get('key_id') ?? '').trim()
  const secret = String(form.get('key_secret') ?? '').trim()
  if (!isKeyId(keyId)) return { error: 'The key ID starts with rzp_test_ or rzp_live_. Copy it from Razorpay again.' }
  if (!/^\S{10,100}$/.test(secret)) return { error: 'Paste the key secret that Razorpay shows together with this key ID.' }
  try {
    await razorpay({ keyId, secret }, '/orders?count=1')
  } catch (error) {
    if (error instanceof RazorpayRefusal && error.status === 401) return { error: 'Razorpay does not accept this key ID and secret together. Copy both again, or make a new key there.' }
    log('Trying the Razorpay keys', error)
    return UNREACHABLE
  }
  return save(
    { razorpay_key_id: keyId, razorpay_key_secret: sealSecret(secret), ...(isTestKey(keyId) && { online_payments_enabled: false }) },
    isTestKey(keyId) ? 'Test keys saved. Try a test payment now.' : 'Live keys saved.',
  )
}

export async function setOnlinePayments(enabled: boolean): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  if (enabled) {
    const keys = await getRazorpayKeys()
    if (!keys) return NO_KEYS
    if (isTestKey(keys.keyId)) return { error: 'These are test keys. Save the live keys first.' }
  }
  return save({ online_payments_enabled: enabled === true }, enabled ? 'Parents can now pay online.' : 'Online payment is off. Payments already on their way are still recorded.')
}

/** A new secret for Razorpay's notifications. Shown once. */
export async function newWebhookSecret(): Promise<ActionOutcome & { secret?: string }> {
  if (!(await isAdmin())) return REFUSED
  const secret = randomBytes(24).toString('hex')
  const saved = await save({ razorpay_webhook_secret: sealSecret(secret) }, 'New secret made')
  return saved.error ? saved : { ...saved, secret }
}

// Trying the test keys -------------------------------------------------------

async function testKeys() {
  const keys = (await isAdmin()) ? await getRazorpayKeys() : null
  return keys && isTestKey(keys.keyId) ? keys : null
}

export async function startTest(): Promise<ActionOutcome & { checkout?: Checkout }> {
  const keys = await testKeys()
  if (!keys) return NO_KEYS
  try {
    const order = await createOrder(keys, 1, `test-${randomBytes(12).toString('hex')}`)
    return { checkout: { key: keys.keyId, order, amount: toPaise(1), name: await getSchoolName(), contact: '' } }
  } catch (error) {
    log('Starting a test payment', error)
    return error instanceof RazorpayRefusal ? { error: `Razorpay refused: ${error.message}` } : UNREACHABLE
  }
}

export async function finishTest(order: string, answer: CheckoutAnswer): Promise<ActionOutcome> {
  const keys = await testKeys()
  if (!keys) return NO_KEYS
  if (!isCheckoutSigned(order, String(answer?.razorpay_payment_id), answer?.razorpay_signature, keys.secret)) return { error: 'The answer from Razorpay could not be confirmed. Save the keys again.' }
  try {
    const { paid } = await orderPayments(keys, order)
    return paid ? { done: 'The test payment arrived. No money moved. When Razorpay has approved your account, save the live keys.' } : { error: 'Razorpay took the test payment but has not completed it yet. Try once more.' }
  } catch (error) {
    log('Finishing a test payment', error)
    return UNREACHABLE
  }
}

// Giving money back ----------------------------------------------------------

export async function giveBack(id: string): Promise<ActionOutcome> {
  if (!(await isAdmin()) || !isUuid(id)) return REFUSED
  const keys = await getRazorpayKeys()
  if (!keys) return NO_KEYS
  const { data: row, error } = await (await createClient()).from('online_payment_list').select('payment_id, amount, refunded, to_refund').eq('id', id)
    .maybeSingle<{ payment_id: string; amount: number; refunded: number; to_refund: number }>()
  if (error || !row) return REFUSED
  const service = createServiceClient()
  const note = async (refunded: number) => {
    const { error } = await service.from('online_payments').update({ refunded }).eq('id', id)
    if (error) throw new Error(`Recording a refund failed: ${error.message}`)
    revalidatePath('/fees', 'layout')
  }
  try {
    // Razorpay knows about refunds that were made in its dashboard.
    const before = (await razorpay<RazorpayPayment>(keys, `/payments/${row.payment_id}`)).amount_refunded / 100
    const due = Math.min(row.to_refund - (before - row.refunded), row.to_refund)
    if (due < 0.01) {
      await note(before)
      return { done: 'This was already given back in Razorpay. The portal has noted it.' }
    }
    // The same key for the same refund, so that pressing twice gives the money back once.
    const refund = await razorpay<{ status: string }>(keys, `/payments/${row.payment_id}/refund`, { amount: toPaise(due) }, { 'x-refund-idempotency': `${id}-${toPaise(before)}` })
    if (refund.status === 'failed') return { error: 'Razorpay could not give this back. Look at the payment in the Razorpay dashboard.' }
    await note(before + due)
    return { done: `${money(due)} is on its way back. It takes 5 to 7 working days.` }
  } catch (problem) {
    log('Giving back an online payment', problem)
    return problem instanceof RazorpayRefusal ? { error: `Razorpay refused: ${problem.message}` } : { error: 'It is not certain whether the money was given back. Press the button again: it is never given back twice.' }
  }
}
