import 'server-only'
import { orderPayments, type RazorpayKeys } from './razorpay'
import { openSecret } from './secret-box'
import { createServiceClient } from './supabase/server'

const WEEK_MS = 7 * 86_400_000

/** The school's Razorpay keys, or null when none are saved or this PC cannot open them. Never send these to a browser. */
export async function getRazorpayKeys(): Promise<(RazorpayKeys & { webhook: string | null }) | null> {
  const { data, error } = await createServiceClient().from('system_settings').select('razorpay_key_id, razorpay_key_secret, razorpay_webhook_secret')
    .maybeSingle<{ razorpay_key_id: string | null; razorpay_key_secret: string | null; razorpay_webhook_secret: string | null }>()
  if (error) throw new Error(`Reading the Razorpay keys failed: ${error.message}`)
  const secret = data?.razorpay_key_secret && openSecret(data.razorpay_key_secret)
  if (!data?.razorpay_key_id || !secret) return null
  return { keyId: data.razorpay_key_id, secret, webhook: data.razorpay_webhook_secret && openSecret(data.razorpay_webhook_secret) }
}

export type Settled = { state: 'paid'; receipt: number | null } | { state: 'waiting' | 'unpaid' }

/** Asks Razorpay whether an order is paid and, if so, makes the receipt. Safe to repeat. */
export async function settleOrder(keys: RazorpayKeys, order: string): Promise<Settled> {
  const { paid, waiting } = await orderPayments(keys, order)
  const service = createServiceClient()
  if (!paid) {
    const { error } = await service.from('online_payments').update({ status: 'Closed' }).eq('order_id', order).eq('status', 'Open').lt('created_at', new Date(Date.now() - WEEK_MS).toISOString())
    if (error) console.error('Closing an unpaid order failed:', error.message)
    return { state: waiting ? 'waiting' : 'unpaid' }
  }
  const { data, error } = await service.rpc('record_online_payment', { order_ref: order, payment_ref: paid.id, paid: paid.amount / 100 })
  if (error) throw new Error(`Recording an online payment failed: ${error.message}`)
  return { state: 'paid', receipt: data }
}

/** Finds payments whose answer never arrived, because a phone lost its connection or the portal has no lasting address. */
export async function checkOpenOrders(): Promise<void> {
  const { data, error } = await createServiceClient().rpc('claim_online_checks')
  if (error) throw new Error(error.message)
  const orders = data as string[]
  if (!orders.length) return
  const keys = await getRazorpayKeys()
  if (!keys) return
  for (const order of orders) {
    try {
      await settleOrder(keys, order)
    } catch (problem) {
      console.error(`Checking the online payment ${order} failed:`, problem instanceof Error ? problem.message : problem)
    }
  }
}
