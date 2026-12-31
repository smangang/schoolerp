import assert from 'node:assert/strict'
import test from 'node:test'
import { mobileDigits, mobileEmail, parseParent, signInEmail, signInName } from './sign-in.ts'

test('one mobile number gives one sign-in however it is written', () => {
  for (const text of ['9876543210', '98765 43210', '+91 98765-43210', '0091 9876543210', '09876543210', ' (98765) 43210 ']) assert.equal(mobileDigits(text), '9876543210', text)
  assert.equal(mobileDigits('9198765432'), '9198765432', 'a number that starts with 91')
  assert.equal(mobileDigits('+44 7700 900123'), '447700900123')
  for (const text of ['', '98765', '98765432101234567', 'ravi', '98765x43210']) assert.equal(mobileDigits(text), null, text)
})

test('people sign in with a mobile number or an email', () => {
  assert.equal(signInEmail('+91 98765 43210'), mobileEmail('9876543210'))
  assert.equal(signInEmail(' Head@School.test '), 'head@school.test')
  assert.equal(signInEmail('head'), null)
  assert.equal(signInName(mobileEmail('9876543210')), '9876543210')
  assert.equal(signInName('head@school.test'), 'head@school.test')
})

test('parent details are checked', () => {
  const form = (full_name: string, mobile: string, relationship: string) => { const data = new FormData(); for (const [key, value] of Object.entries({ full_name, mobile, relationship })) data.set(key, value); return data }
  assert.deepEqual(parseParent(form(' Mina Roy ', '98765 43210', 'Mother')), { value: { full_name: 'Mina Roy', mobile: '9876543210', relationship: 'Mother' } })
  for (const bad of [form('', '9876543210', 'Mother'), form('M', '98765', 'Mother'), form('M', '9876543210', 'Aunt')]) assert.ok('error' in parseParent(bad))
})
