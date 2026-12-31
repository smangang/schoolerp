import assert from 'node:assert/strict'
import test from 'node:test'
import { checkMeeting, slotTimes } from './meetings.ts'

test('slots fit into the meeting', () => {
  assert.deepEqual(slotTimes('09:50', '10:25', 10), ['09:50', '10:00', '10:10'])
  assert.deepEqual(slotTimes('09:00', '09:05', 10), [])
  assert.equal(slotTimes('00:00', '23:59', 5).length, 287)
})

test('a meeting is checked', () => {
  const form = (fields: Record<string, string>, classes = ['a', 'b']) => {
    const data = new FormData()
    for (const [key, value] of Object.entries({ title: ' Term  1 ', day: '2027-01-09', starts: '09:00', ends: '12:00', minutes: '10', note: '', ...fields })) data.set(key, value)
    for (const id of classes) data.append('classes', id)
    return data
  }
  assert.deepEqual(checkMeeting(form({})), { value: { title: 'Term 1', note: null, day: '2027-01-09', starts: '09:00', ends: '12:00', minutes: 10, classes: ['a', 'b'] } })
  const wrong: [Record<string, string>, RegExp][] = [[{ title: '' }, /title/], [{ day: '2027-02-30' }, /day/], [{ starts: '9:00' }, /starts and ends/], [{ ends: '08:00' }, /before it starts/], [{ minutes: '7' }, /how long/], [{ ends: '09:05' }, /shorter/], [{ note: 'x'.repeat(501) }, /note/]]
  for (const [fields, message] of wrong) {
    const result = checkMeeting(form(fields))
    assert.match('error' in result ? result.error : 'accepted', message)
  }
  assert.ok('error' in checkMeeting(form({}, [])))
})
