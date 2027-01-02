import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calendarMonths, calendarYears, holidaysOf, shortDays, twoColumns } from './holiday-calendar.ts'

const holiday = (name: string, starts: string, ends = starts) => ({ id: name, name, starts, ends, staff_off: true })
const year = { id: 'a', name: '2026-2027', start_date: '2026-04-01', end_date: '2027-03-31' }
const next = { id: 'b', name: '2027-2028', start_date: '2027-04-01', end_date: '2028-03-31' }
const all = [holiday('Republic Day', '2027-01-26'), holiday('Winter', '2026-12-28', '2027-01-03'), holiday('Old', '2026-03-31'), holiday('Over the end', '2027-03-30', '2027-04-02')]

test('picks the holidays of a year, first one first', () => {
  assert.deepEqual(holidaysOf(all, year).map(({ name }) => name), ['Winter', 'Republic Day', 'Over the end'])
  assert.deepEqual(calendarYears([next, year], all, '2027-01-02').map(({ id }) => id), ['a', 'b'])
  assert.deepEqual(calendarYears([next, year], all.slice(0, 3), '2027-01-02').map(({ id }) => id), ['a'])
  assert.deepEqual(calendarYears([next, year], all, '2027-04-01').map(({ id }) => id), ['b'])
})

test('lays out the months in weeks from Sunday', () => {
  const months = calendarMonths(year, all)
  assert.equal(months.length, 12)
  const january = months[9]
  assert.equal(january.name, 'January 2027')
  // 1 January 2027 is a Friday.
  assert.deepEqual(january.weeks[0], [null, null, null, null, null, { day: 1, kind: 'holiday' }, { day: 2, kind: 'holiday' }])
  assert.equal(january.weeks[1][0]?.kind, 'holiday')
  assert.equal(january.weeks[2][0]?.kind, 'sunday')
  assert.equal(january.weeks[2][1]?.kind, 'school')
  assert.ok(months.every(({ weeks }) => weeks.every((week) => week.length === 7)))
  assert.equal(months[10].weeks.flat().filter(Boolean).length, 28)
})

test('writes days shortly', () => {
  assert.equal(shortDays({ starts: '2027-01-26', ends: '2027-01-26' }), '26 Jan, Tue')
  assert.equal(shortDays({ starts: '2026-10-12', ends: '2026-10-20' }), '12 to 20 Oct')
  assert.equal(shortDays({ starts: '2026-12-28', ends: '2027-01-03' }), '28 Dec to 3 Jan')
})

test('splits a list into two even columns', () => {
  assert.deepEqual(twoColumns([1, 1, 1], (n) => n), { columns: [[1, 1], [1]], height: 2 })
  assert.deepEqual(twoColumns([3, 1, 1], (n) => n), { columns: [[3], [1, 1]], height: 3 })
  assert.deepEqual(twoColumns([], () => 1), { columns: [[], []], height: 0 })
})
