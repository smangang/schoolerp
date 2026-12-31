import assert from 'node:assert/strict'
import test from 'node:test'
import { checkLeave, describeDays, describeSpan, leaveDays, weekday, workingDates } from './leave.ts'

const NOW = '2026-12-31' // A Thursday.
const form = (fields: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries({ kind: 'Casual', starts: '2027-01-04', reason: 'Wedding', ...fields })) data.set(key, value); return data }

test('a request is tidied and checked', () => {
  assert.deepEqual(checkLeave(form({}), NOW), { value: { kind: 'Casual', starts: '2027-01-04', ends: '2027-01-04', half: false, reason: 'Wedding' } })
  assert.ok('value' in checkLeave(form({ half: 'on' }), NOW))
  assert.ok('value' in checkLeave(form({ starts: '2026-12-01', ends: '2026-12-05' }), NOW), 'written down afterwards')
  const wrong: [Record<string, string>, RegExp][] = [
    [{ kind: 'Holiday' }, /kind/], [{ starts: '' }, /first day/], [{ starts: '2027-02-30' }, /first day/], [{ ends: 'x' }, /last day/], [{ ends: '2027-01-03' }, /before the first/],
    [{ starts: '2026-11-30' }, /30 days ago/], [{ starts: '2028-01-03' }, /year away/], [{ ends: '2027-08-01' }, /180 days/], [{ ends: '2027-01-05', half: 'on' }, /one day only/],
    [{ starts: '2027-01-03' }, /Sundays only/], [{ reason: ' ' }, /reason/], [{ reason: 'x'.repeat(501) }, /Shorten/],
  ]
  for (const [fields, message] of wrong) {
    const result = checkLeave(form(fields), NOW)
    assert.match('error' in result ? result.error : 'accepted', message, JSON.stringify(fields).slice(0, 80))
  }
})

test('Sundays are not days of leave', () => {
  const week = { starts: '2027-01-01', ends: '2027-01-05', half_day: false }
  assert.deepEqual(workingDates(week), ['2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05'])
  assert.equal(leaveDays(week), 4)
  assert.equal(leaveDays(week, '2027-01-04', '2027-12-31'), 2, 'only the part in a school year')
  assert.equal(leaveDays({ starts: '2027-01-04', ends: '2027-01-04', half_day: true }), 0.5)
  assert.equal(leaveDays(week, '2027-02-01'), 0)
})

test('leave in words', () => {
  assert.deepEqual([0.5, 1, 2.5].map(describeDays), ['half a day', '1 day', '2.5 days'])
  assert.match(describeSpan({ starts: '2027-01-04', ends: '2027-01-04' }), /^Mon,? 4 Jan,? 2027$/)
  assert.match(describeSpan({ starts: '2027-01-04', ends: '2027-01-05' }), / to Tue/)
  assert.deepEqual([weekday('2027-01-04'), weekday('2027-01-03')], [1, 7])
})
