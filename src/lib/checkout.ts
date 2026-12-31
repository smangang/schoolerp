import type { Checkout, CheckoutAnswer } from './razorpay'

type Window_ = Window & { Razorpay?: new (options: object) => { open(): void } }

function loadCheckout(): Promise<void> {
  if ((window as Window_).Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error('Razorpay did not load'))
    }
    document.head.append(script)
  })
}

/** Opens Razorpay's payment window. Null when the person closed it. */
export async function openCheckout({ key, order, amount, name, contact }: Checkout, description: string): Promise<CheckoutAnswer | null> {
  await loadCheckout()
  const color = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
  return new Promise((resolve) => {
    const Razorpay = (window as Window_).Razorpay!
    new Razorpay({
      key, order_id: order, amount, currency: 'INR', name, description,
      prefill: { contact },
      ...(color.startsWith('#') && { theme: { color } }),
      handler: resolve,
      modal: { ondismiss: () => resolve(null), confirm_close: true },
    }).open()
  })
}
