import assert from 'node:assert/strict'
import test from 'node:test'
import { mobileDigits, mobileEmail, parseParent, signInEmails, signInName, studentEmail } from './sign-in.ts'

test('one mobile number gives one sign-in however it is written', () => {
  for (const text of ['9876543210', '98765 43210', '+91 98765-43210', '0091 9876543210', '09876543210', ' (98765) 43210 ']) assert.equal(mobileDigits(text), '9876543210', text)
  assert.equal(mobileDigits('9198765432'), '9198765432', 'a number that starts with 91')
  assert.equal(mobileDigits('+44 7700 900123'), '447700900123')
  for (const text of ['', '98765', '98765432101234567', 'ravi', '98765x43210']) assert.equal(mobileDigits(text), null, text)
})

test('people sign in with a mobile number, an admission number or an email', () => {
  assert.deepEqual(signInEmails('+91 98765 43210')[0], mobileEmail('9876543210'))
  assert.deepEqual(signInEmails(' Head@School.test '), ['head@school.test'])
  assert.deepEqual(signInEmails(' 1042 '), [studentEmail('1042')])
  assert.deepEqual(signInEmails('2026000123'), [mobileEmail('2026000123'), studentEmail('2026000123')])
  assert.deepEqual(signInEmails('  '), [])
  assert.equal(signInName(mobileEmail('9876543210')), '9876543210')
  assert.equal(signInName('head@school.test'), 'head@school.test')
})

test('an admission number makes one safe address', () => {
  assert.equal(studentEmail(' SCH/2026/009'), 'sch_2f2026_2f009@student.invalid')
  assert.equal(studentEmail('A  12'), studentEmail('a 12'))
  assert.notEqual(studentEmail('A_1'), studentEmail('A/1'))
  for (const text of ['sch/2026/009', 'a_1 %', 'কখ-१२']) {
    assert.match(studentEmail(text), /^[a-z0-9_-]+@student\.invalid$/)
    assert.equal(signInName(studentEmail(text)), text)
  }
})

test('parent details are checked', () => {
  const form = (full_name: string, mobile: string, relationship: string) => { const data = new FormData(); for (const [key, value] of Object.entries({ full_name, mobile, relationship })) data.set(key, value); return data }
  assert.deepEqual(parseParent(form(' Mina Roy ', '98765 43210', 'Mother')), { value: { full_name: 'Mina Roy', mobile: '9876543210', relationship: 'Mother' } })
  for (const bad of [form('', '9876543210', 'Mother'), form('M', '98765', 'Mother'), form('M', '9876543210', 'Aunt')]) assert.ok('error' in parseParent(bad))
})
