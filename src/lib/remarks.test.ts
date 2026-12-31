import assert from 'node:assert/strict'
import test from 'node:test'
import { checkRemark } from './remarks.ts'

const form = (fields: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries(fields)) data.set(key, value); return data }

test('a remark says who can read it', () => {
  assert.deepEqual(checkRemark(form({ body: ' Helps\r\nothers ', readers: 'family' })), { body: 'Helps\nothers', shared: true })
  assert.deepEqual(checkRemark(form({ body: 'x', readers: 'school' })), { body: 'x', shared: false })
  const wrong: [Record<string, string>, RegExp][] = [[{ body: ' ', readers: 'school' }, /Write/], [{ body: 'x' }, /who can read/], [{ body: 'x', readers: 'all' }, /who can read/], [{ body: 'x'.repeat(1001), readers: 'school' }, /Shorten/]]
  for (const [fields, message] of wrong) {
    const result = checkRemark(form(fields))
    assert.match('error' in result ? result.error : '', message)
  }
})
