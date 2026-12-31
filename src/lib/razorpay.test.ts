import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { isCheckoutSigned, isKeyId, isTestKey, paidOrder, readPayments, toPaise } from './razorpay.ts'
import { openSecret, sealSecret } from './secret-box.ts'
import { isSigned } from './signature.ts'

const sign = (text: string, secret: string) => createHmac('sha256', secret).update(text).digest('hex')
const payment = (status: string, currency = 'INR') => ({ id: `pay_${status}`, status, currency, amount: 50000, amount_refunded: 0 })

test('amounts become whole paise', () => {
  assert.equal(toPaise(1250.5), 125050)
  assert.equal(toPaise(1.15), 115)
  assert.equal(toPaise(8.29), 829)
})

test('only a signature made with the secret counts', () => {
  assert.ok(isCheckoutSigned('order_1', 'pay_1', sign('order_1|pay_1', 'secret'), 'secret'))
  assert.ok(!isCheckoutSigned('order_1', 'pay_2', sign('order_1|pay_1', 'secret'), 'secret'))
  assert.ok(!isSigned('{}', sign('{}', 'other'), 'secret'))
  for (const bad of [undefined, null, '', 'abc', 'z'.repeat(64)]) assert.ok(!isSigned('{}', bad, 'secret'))
})

test('an order is paid once its money is captured', () => {
  assert.equal(readPayments([payment('failed'), payment('captured')]).paid?.id, 'pay_captured')
  assert.deepEqual(readPayments([payment('failed'), payment('authorized')]), { paid: null, waiting: true })
  assert.deepEqual(readPayments([payment('failed')]), { paid: null, waiting: false })
  assert.deepEqual(readPayments([]), { paid: null, waiting: false })
  assert.equal(readPayments([payment('captured', 'USD')]).paid, null)
})

test('notifications about arrived payments name their order', () => {
  const body = (event: string) => JSON.stringify({ event, payload: { payment: { entity: { order_id: 'order_1' } } } })
  assert.equal(paidOrder(body('order.paid')), 'order_1')
  assert.equal(paidOrder(body('payment.captured')), 'order_1')
  assert.equal(paidOrder(body('payment.failed')), null)
  for (const bad of ['', 'null', '[]', '{"event":"order.paid"}']) assert.equal(paidOrder(bad), null)
})

test('key IDs', () => {
  assert.ok(isKeyId('rzp_test_AbC123xyz') && isTestKey('rzp_test_AbC123xyz'))
  assert.ok(isKeyId('rzp_live_AbC123xyz') && !isTestKey('rzp_live_AbC123xyz'))
  assert.ok(!isKeyId('AbC123xyz') && !isKeyId('rzp_live_ab c'))
})

test('a sealed secret opens with its own key only', () => {
  const key = 'a'.repeat(64)
  assert.equal(openSecret(sealSecret('secret', key), key), 'secret')
  assert.equal(openSecret(sealSecret('secret', key), 'b'.repeat(64)), null)
  assert.equal(openSecret('v1:AAAA', key), null)
})
