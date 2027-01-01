'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { receiptNo } from '@/lib/fees'
import { getRazorpayKeys, settleOrder } from '@/lib/online-payments'
import { createRateLimit } from '@/lib/rate-limit'
import { createOrder, isCheckoutSigned, toPaise, type Checkout, type CheckoutAnswer } from '@/lib/razorpay'
import { getSchoolName, getSession } from '@/lib/session'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const UNAVAILABLE = { error: 'Online payment does not work right now. No money was taken. Try again later, or pay at the school office.' }
const mayStart = createRateLimit(20, 10 * 60_000)

async function parentSession() {
  const session = await getSession()
  return session?.role === 'parent' && !session.mustChangePassword ? session : null
}
const refresh = () => revalidatePath('/family', 'layout')
const log = (what: string, error: unknown) => console.error(`${what} failed:`, error instanceof Error ? error.message : error)

export async function startPayment(student: string, bills: string[], total: number): Promise<ActionOutcome & { checkout?: Checkout }> {
  const session = await parentSession()
  if (!session || !isUuid(student) || !Array.isArray(bills) || !bills.length || bills.length > 200 || !bills.every(isUuid) || typeof total !== 'number') return { error: 'Sign in again and retry.' }
  if (total < 1) return { error: 'Razorpay takes payments of ₹1 or more.' }
  if (!mayStart(session.id)) return { error: 'Too many tries. Wait 10 minutes, or pay at the school office.' }
  const supabase = await createClient()
  try {
    const keys = await getRazorpayKeys()
    if (!keys) return UNAVAILABLE

    // An earlier payment may have gone through without the phone noticing. Nobody should pay twice.
    const { data: open } = await supabase.from('online_payments').select('order_id').eq('student_id', student).eq('status', 'Open').not('order_id', 'is', null)
      .order('created_at', { ascending: false }).limit(5).returns<{ order_id: string }[]>()
    const settled = await Promise.all((open ?? []).map(({ order_id }) => settleOrder(keys, order_id)))
    if (settled.some(({ state }) => state === 'paid')) {
      refresh()
      return { done: 'Your earlier payment has arrived, so nothing more was taken. Its receipt is below.' }
    }

    const { data, error } = await supabase.rpc('start_online_payment', { target_student: student, chosen: bills, expected: total }).single<{ payment: string; order_ref: string | null }>()
    if (error?.code === 'P0002') {
      refresh()
      return { error: 'These bills have just changed. Check what is still to pay and try again.' }
    }
    if (error?.code === 'DM002') return { error: 'This is a demo student, so no real payment can be made.' }
    if (error) throw new Error(error.message)
    let order = data.order_ref
    if (!order) {
      order = await createOrder(keys, total, data.payment)
      const saved = await createServiceClient().from('online_payments').update({ order_id: order }).eq('id', data.payment).select('id')
      // An order the portal does not know must not be paid.
      if (saved.error || !saved.data.length) throw new Error(saved.error?.message ?? 'The order was not saved')
    }
    const { data: profile } = await supabase.from('profiles').select('phone').eq('id', session.id).maybeSingle<{ phone: string | null }>()
    return { checkout: { key: keys.keyId, order, amount: toPaise(total), name: await getSchoolName(), contact: profile?.phone ?? '' } }
  } catch (error) {
    log('Starting an online payment', error)
    return UNAVAILABLE
  }
}

/** After the payment window: whether the money arrived. An answer of null means that the window was closed. */
export async function finishPayment(order: string, answer: CheckoutAnswer | null): Promise<ActionOutcome & { waiting?: boolean }> {
  if (!(await parentSession()) || typeof order !== 'string') return { error: 'Sign in again to see whether your payment arrived.' }
  // Row-level security finds only orders for this parent's own children.
  const { data } = await (await createClient()).from('online_payments').select('id').eq('order_id', order).maybeSingle()
  if (!data) return { error: 'Sign in again to see whether your payment arrived.' }
  try {
    const keys = await getRazorpayKeys()
    if (!keys) return { waiting: true }
    if (answer && !isCheckoutSigned(order, String(answer.razorpay_payment_id), answer.razorpay_signature, keys.secret)) {
      log('Checking a payment signature', order)
      return { error: 'This payment could not be confirmed. Ask the school office before paying again.' }
    }
    const result = await settleOrder(keys, order)
    if (result.state === 'paid') {
      refresh()
      return { done: result.receipt ? `Paid. ${receiptNo(result.receipt)} is your receipt, listed below.` : 'Your payment arrived, but these bills were already paid. The school will give the money back.' }
    }
    return answer || result.state === 'waiting' ? { waiting: true } : { error: 'The payment was not completed.' }
  } catch (error) {
    log('Confirming an online payment', error)
    return { waiting: true }
  }
}
