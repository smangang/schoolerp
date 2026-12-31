import { createHmac, timingSafeEqual } from 'node:crypto'

const API = 'https://api.razorpay.com/v1'

export interface RazorpayKeys { keyId: string; secret: string }
export interface RazorpayPayment { id: string; status: string; amount: number; currency: string; amount_refunded: number }

/** What the browser needs to open Razorpay's payment window. */
export interface Checkout { key: string; order: string; amount: number; name: string; contact: string }
/** What the payment window hands back. */
export interface CheckoutAnswer { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }

export const toPaise = (rupees: number) => Math.round(rupees * 100)
export const isTestKey = (keyId: string) => keyId.startsWith('rzp_test_')
export const isKeyId = (text: string) => /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(text)

/** Whether Razorpay, or anyone else who knows the secret, signed this text. */
export function isSigned(text: string, signature: unknown, secret: string): boolean {
  if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) return false
  return timingSafeEqual(createHmac('sha256', secret).update(text).digest(), Buffer.from(signature, 'hex'))
}

export const isCheckoutSigned = (order: string, payment: string, signature: unknown, secret: string) => isSigned(`${order}|${payment}`, signature, secret)

/** Which payment settled an order, and whether one is still on its way through the bank. */
export function readPayments(payments: RazorpayPayment[]): { paid: RazorpayPayment | null; waiting: boolean } {
  const paid = payments.find(({ status, currency }) => status === 'captured' && currency === 'INR') ?? null
  return { paid, waiting: !paid && payments.some(({ status }) => status === 'authorized' || status === 'created') }
}

/** The order a notification from Razorpay is about, when it is about a payment that arrived. */
export function paidOrder(body: string): string | null {
  try {
    const { event, payload } = JSON.parse(body)
    const order = payload?.payment?.entity?.order_id
    return (event === 'order.paid' || event === 'payment.captured') && typeof order === 'string' ? order : null
  } catch {
    return null
  }
}

/** Razorpay said no. Any other error means that it could not be reached. */
export class RazorpayRefusal extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function razorpay<T>({ keyId, secret }: RazorpayKeys, path: string, body?: object, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`, ...(body && { 'content-type': 'application/json' }), ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  })
  const answer = await response.json().catch(() => null)
  if (response.ok && answer) return answer as T
  if (response.status >= 500 || !answer) throw new Error(`Razorpay answered ${response.status}`)
  throw new RazorpayRefusal(response.status, answer.error?.description ?? `Razorpay answered ${response.status}`)
}

/** Payments go through to the school by themselves, whatever the setting in Razorpay's dashboard. */
export async function createOrder(keys: RazorpayKeys, amount: number, receipt: string): Promise<string> {
  const order = await razorpay<{ id: string }>(keys, '/orders', {
    amount: toPaise(amount), currency: 'INR', receipt,
    payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 7200, manual_expiry_period: 7200, refund_speed: 'normal' } },
  })
  return order.id
}

export async function orderPayments(keys: RazorpayKeys, order: string) {
  const { items } = await razorpay<{ items: RazorpayPayment[] }>(keys, `/orders/${encodeURIComponent(order)}/payments`)
  return readPayments(items)
}
