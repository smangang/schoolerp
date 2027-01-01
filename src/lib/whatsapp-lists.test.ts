import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkNotice, contacts, describeProgress, isList, showNumber, vcards, type Person } from './whatsapp-lists.ts'

const person = (more: Partial<Person>): Person => ({ kind: 'student', class: 'Class 5', name: 'Anita', detail: 'Class 5 A', number: '919876543210', blocked: null, ...more })

test('a notice is one line of a bounded length', () => {
  assert.deepEqual(checkNotice(' School is\n\nclosed  tomorrow. '), { value: 'School is closed tomorrow.' })
  assert.ok('error' in checkNotice('  '))
  assert.ok('error' in checkNotice(null))
  assert.ok('value' in checkNotice('a'.repeat(600)))
  assert.ok('error' in checkNotice('a'.repeat(601)))
})

test('only known lists', () => {
  assert.ok(isList('families') && isList('11111111-2222-3333-4444-555555555555'))
  assert.ok(!isList('parents') && !isList('') && !isList(undefined))
})

test('one contact for each number, without those who get nothing', () => {
  const list = contacts([person({}), person({ name: 'Bikash', class: 'Class 2' }), person({ number: null, blocked: 'none' }), person({ number: '911111111111', blocked: 'off' }), person({ kind: 'teaching', class: null, name: 'Mina', number: '919876500000' })])
  assert.deepEqual(list, [{ number: '919876543210', name: 'Class 5 Anita (parent), Class 2 Bikash (parent)' }, { number: '919876500000', name: 'Teaching staff Mina' }])
})

test('the contact file can hold any name', () => {
  const file = vcards([{ name: 'A; B, C\\D\nE', number: '919876543210' }, { name: 'अनीता '.repeat(20), number: '9779841234567' }], 'My School')
  assert.match(file, /FN:A\\; B\\, C\\\\D E\r\n/)
  assert.match(file, /TEL;TYPE=CELL:\+919876543210\r\n/)
  assert.ok(file.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75))
  assert.ok(file.replaceAll('\r\n ', '').includes('अनीता '.repeat(20).trim()))
})

test('what the office reads', () => {
  assert.equal(showNumber('919876543210'), '+91 98765 43210')
  assert.equal(showNumber('9779841234567'), '+9779841234567')
  assert.equal(describeProgress({ people: 9, waiting: 2, sent: 6, failed: 1, read: 3 }), '6 of 9 sent, 2 waiting, 1 not sent, 3 read')
  assert.equal(describeProgress({ people: 9, waiting: 0, sent: 9, failed: 0, read: 0 }), '9 of 9 sent')
})
