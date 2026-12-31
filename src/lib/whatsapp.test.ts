import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeMessage, fillTemplate, readRefusal, readReports, TEMPLATES, whatsAppNumber } from './whatsapp.ts'

test('numbers get the code of India unless they have their own', () => {
  assert.equal(whatsAppNumber(['98765 43210']), '919876543210')
  assert.equal(whatsAppNumber(['+91 98765-43210']), '919876543210')
  assert.equal(whatsAppNumber(['09876543210']), '919876543210')
  assert.equal(whatsAppNumber(['+977 984 123 4567']), '9779841234567')
  assert.equal(whatsAppNumber(['2450123', '9876543210']), '919876543210')
  assert.equal(whatsAppNumber([]), null)
})

test('the wording keeps Meta’s rules', () => {
  for (const { name, text, example } of Object.values(TEMPLATES)) {
    assert.ok(!/^\{\{|\}\}$/.test(text))
    assert.deepEqual(text.match(/\{\{\d\}\}/g), ['', ...example].map((_, i) => `{{${i + 1}}}`))
    assert.match(name, /^[a-z0-9_]+$/)
  }
  const text = fillTemplate('absence', ['My\nSchool', 'A  $& B', 'Class 1', '1 May 2027'])
  assert.ok(text.startsWith('Attendance message from My School: A $& B of Class 1 was marked absent on 1 May 2027.'))
})

test('refusals are about one parent, a busy moment or the whole account', () => {
  assert.equal(readRefusal({ code: 131026, message: '' }).kind, 'recipient')
  assert.equal(readRefusal({ code: 130429, message: '' }).kind, 'later')
  assert.equal(readRefusal({ code: 190, message: '' }).kind, 'account')
  assert.equal(readRefusal({ code: 132001, message: '' }).kind, 'wording')
  assert.deepEqual(readRefusal({ code: 99999, message: 'Odd' }), { kind: 'account', text: 'Meta refused: Odd (99999)' })
})

test('reports are read from a notification', () => {
  const statuses = [{ id: 'a', status: 'sent' }, { id: 'a', status: 'read' }, { id: 'b', status: 'failed', errors: [{ code: 131026, title: 'x' }] }, { status: 'read' }]
  const body = JSON.stringify({ entry: [{ changes: [{ value: { statuses } }, { value: { messages: [{}] } }] }] })
  assert.deepEqual(readReports(body).map(({ id, status }) => id + status), ['aread', 'bfailed'])
  assert.match(readReports(body)[1].error!, /not on WhatsApp/)
  for (const bad of ['', 'null', '{}', '[]', '{"entry":[{}]}', '{"entry":5}']) assert.deepEqual(readReports(bad), [])
})

test('what the office reads', () => {
  assert.equal(describeMessage({ status: 'Sent', delivery: null, error: null }), 'Message sent')
  assert.equal(describeMessage({ status: 'Sent', delivery: 'read', error: null }), 'Message read')
  assert.equal(describeMessage({ status: 'Failed', delivery: null, error: 'Blocked' }), 'No message: Blocked')
})
