import assert from 'node:assert/strict'
import test from 'node:test'
import { checkHoliday, comingHolidays, holidayDays, holidayOn, type Holiday } from './holidays.ts'
import { checkLeave, leaveDays } from './leave.ts'

const form = (fields: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries({ name: 'Diwali', starts: '2027-10-29', ...fields })) data.set(key, value); return data }
const holiday = (name: string, starts: string, ends = starts, staff_off = true): Holiday => ({ id: name, name, starts, ends, staff_off })
const LIST = [holiday('Winter', '2027-01-11', '2027-01-16', false), holiday('Republic Day', '2027-01-26'), holiday('New Year', '2027-01-01')]

test('a holiday is tidied and checked', () => {
  assert.deepEqual(checkHoliday(form({ name: ' Diwali   break ' })), { value: { name: 'Diwali break', starts: '2027-10-29', ends: '2027-10-29', staff_off: true } })
  const students = checkHoliday(form({ ends: '2027-11-02', staff_works: 'on' }))
  assert.equal('value' in students && students.value.staff_off, false)
  const wrong: Record<string, string>[] = [{ name: ' ' }, { name: 'x'.repeat(81) }, { starts: '' }, { starts: '2027-02-30' }, { ends: 'x' }, { ends: '2027-10-28' }, { ends: '2028-10-29' }]
  for (const bad of wrong) assert.ok('error' in checkHoliday(form(bad)), JSON.stringify(bad))
})

test('holidays are found by day', () => {
  assert.equal(holidayOn(LIST, '2027-01-16')?.name, 'Winter')
  assert.equal(holidayOn(LIST, '2027-01-17'), undefined)
  assert.deepEqual(comingHolidays(LIST, '2027-01-12').map(({ name }) => name), ['Winter', 'Republic Day'])
  assert.match(holidayDays(LIST[0]), /^Mon.*11 Jan.* to Sat/)
})

test('leave does not count holidays of the staff', () => {
  // Monday to Saturday, around a Tuesday off.
  assert.equal(leaveDays({ starts: '2027-01-25', ends: '2027-01-30', half_day: false }, undefined, undefined, LIST), 5)
  assert.equal(leaveDays({ starts: '2027-01-11', ends: '2027-01-12', half_day: false }, undefined, undefined, LIST), 2, 'only the students are off')
  const ask = (starts: string) => { const data = new FormData(); for (const [key, value] of Object.entries({ kind: 'Casual', starts, reason: 'x' })) data.set(key, value); return checkLeave(data, '2026-12-31', LIST) }
  assert.match((ask('2027-01-26') as { error: string }).error, /holidays/)
  assert.ok('value' in ask('2027-01-27'))
})
