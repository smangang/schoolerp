import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attended, canMark, daysOf, describeCounts, isSunday, pickDay, pickMonth, shiftMonth } from './attendance.ts'

test('falls back to today for a day that is missing, wrong or still to come', () => {
  assert.equal(pickDay('2026-12-30', '2026-12-31'), '2026-12-30')
  for (const value of [undefined, '', '2026-02-30', '2027-01-01', ['2026-12-01']]) assert.equal(pickDay(value, '2026-12-31'), '2026-12-31')
  assert.equal(pickMonth('2026-11', '2026-12-31'), '2026-11')
  for (const value of ['2026-13', '2027-01', 'x']) assert.equal(pickMonth(value, '2026-12-31'), '2026-12')
})

test('moves between months and lists their days', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(daysOf('2028-02').length, 29)
  assert.deepEqual([daysOf('2026-12')[0], daysOf('2026-12').at(-1)], ['2026-12-01', '2026-12-31'])
  assert.equal(isSunday('2026-12-27'), true)
  assert.equal(isSunday('2026-12-28'), false)
})

test('teachers mark the last week, the super admin any past day, the office none', () => {
  const now = '2027-01-03'
  assert.equal(canMark('teacher', '2026-12-27', now), true)
  assert.equal(canMark('teacher', '2026-12-26', now), false)
  assert.equal(canMark('super_admin', '2026-04-01', now), true)
  assert.equal(canMark('super_admin', '2027-01-04', now), false)
  assert.equal(canMark('accountant', now, now), false)
})

test('counts late as attended and leave as away', () => {
  assert.deepEqual(attended(['Present', 'Late', 'Excused', 'Absent']), { came: 2, days: 4, percent: 50 })
  assert.equal(attended([]).percent, null)
  assert.equal(describeCounts({ Present: 36, Absent: 2, Late: 0, Excused: 1 }), '36 present, 2 absent, 1 on leave')
})
