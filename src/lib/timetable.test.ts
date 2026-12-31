import assert from 'node:assert/strict'
import { test } from 'node:test'
import { busyMap, checkPeriods, clash, COMMON_DAY, copyDay, nextPeriod, reassign, sameWeek, shortTime, weekday, withBreaks, type Lesson } from './timetable.ts'

const maths: Lesson = { subject_id: 'm', teacher_id: 't1', room: null }
const science: Lesson = { subject_id: 's', teacher_id: 't2', room: 'Lab 1' }

test('checks period times', () => {
  assert.equal(checkPeriods(COMMON_DAY), null)
  assert.deepEqual([COMMON_DAY[3].end, COMMON_DAY[4].start, COMMON_DAY[7].end], ['11:40', '12:10', '14:50'])
  assert.match(checkPeriods([])!, /at least one/)
  assert.match(checkPeriods([{ start: '09:00', end: '' }])!, /both times/)
  assert.match(checkPeriods([{ start: '09:00', end: '08:40' }])!, /ends before/)
  assert.match(checkPeriods([{ start: '09:00', end: '09:40' }, { start: '09:30', end: '10:10' }])!, /Period 2 starts before period 1/)
  assert.deepEqual(nextPeriod([{ start: '09:00', end: '09:45' }]), { start: '09:45', end: '10:30' })
  assert.equal(nextPeriod([{ start: '22:00', end: '23:30' }]), null)
})

test('shows gaps as breaks and times without seconds', () => {
  const rows = withBreaks([
    { period_no: 1, start_time: '09:00:00', end_time: '09:40:00' },
    { period_no: 2, start_time: '09:40:00', end_time: '10:20:00' },
    { period_no: 3, start_time: '10:40:00', end_time: '11:20:00' },
  ])
  assert.deepEqual(rows.map((row) => ('period' in row ? row.period.period_no : 'break')), [1, 2, 'break', 3])
  assert.deepEqual(['13:20:00', '09:05:00', '12:10'].map(shortTime), ['1:20', '9:05', '12:10'])
  assert.deepEqual(['2026-12-28', '2027-01-03'].map(weekday), [1, 7])
})

test('finds a busy teacher or room, whatever its capitals', () => {
  const busy = busyMap([{ day: 1, period: 2, teacher_id: 't2', room: 'lab 1', section: '6 B' }])
  assert.deepEqual(clash(busy, '1 2', science), { what: 'teacher', section: '6 B' })
  assert.deepEqual(clash(busy, '1 2', { teacher_id: 't9', room: ' LAB 1 ' }), { what: 'room', section: '6 B' })
  assert.equal(clash(busy, '1 3', science), null)
  assert.equal(clash(busy, '1 2', maths), null)
})

test('copies a day, leaving out clashes', () => {
  const busy = busyMap([{ day: 3, period: 2, teacher_id: 't2', room: null, section: '6 B' }])
  const { week, skipped } = copyDay({ '1 1': maths, '1 2': science, '2 3': maths, '3 2': maths }, 1, [1, 2, 3], busy)
  assert.equal(skipped, 1)
  assert.equal(week['3 2'], maths)
  assert.equal(week['6 2'], science)
  assert.equal(week['2 3'], undefined)
})

test('hands a subject to another teacher where they are free', () => {
  const busy = busyMap([{ day: 2, period: 1, teacher_id: 't3', room: null, section: '6 B' }])
  const before = { '1 1': maths, '2 1': maths, '1 2': science }
  const { week, skipped } = reassign(before, { ...maths, teacher_id: 't3' }, busy)
  assert.deepEqual([week['1 1'].teacher_id, week['2 1'].teacher_id, skipped], ['t3', 't1', 1])
  assert.equal(sameWeek(before, week), false)
  assert.equal(sameWeek(before, { ...before }), true)
})
