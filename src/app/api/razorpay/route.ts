import { getRazorpayKeys, settleOrder } from '@/lib/online-payments'
import { paidOrder } from '@/lib/razorpay'
import { isSigned } from '@/lib/signature'

/** Razorpay calls this when a payment arrives. It only says which order to look at: the rest is asked from Razorpay itself. */
export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 200_000) return new Response(null, { status: 413 })
  const body = await request.text()
  const keys = await getRazorpayKeys()
  if (!keys?.webhook || !isSigned(body, request.headers.get('x-razorpay-signature'), keys.webhook)) return new Response(null, { status: 401 })
  const order = paidOrder(body)
  if (order) {
    try {
      await settleOrder(keys, order)
    } catch (error) {
      // The school may use the same Razorpay account elsewhere, so an unknown order is not a fault. The minute check covers the rest.
      console.error('A notification from Razorpay was not used:', error instanceof Error ? error.message : error)
    }
  }
  return new Response(null, { status: 200 })
}
