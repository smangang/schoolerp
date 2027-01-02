import assert from 'node:assert/strict'
import test from 'node:test'
import { COMMON_DAY } from './timetable.ts'
import { checkTimings, firstTimings, planOf, planPeriods, publicHours, timingAfter, timingOn, type Timing } from './timings.ts'

const [summer, winter] = firstTimings()

test('each set runs from its date until the next one, across the new year', () => {
  const on = (day: string) => timingOn([winter, summer], day)?.name
  assert.deepEqual(['2027-02-28', '2027-03-01', '2027-10-31', '2027-11-01', '2027-12-31', '2028-01-01', '2028-02-29'].map(on), ['Winter', 'Summer', 'Summer', 'Winter', 'Winter', 'Winter', 'Winter'])
  assert.equal(timingAfter([summer, winter], '2027-12-05')?.name, 'Summer')
  assert.equal(timingAfter([summer, winter], '2027-05-05')?.name, 'Winter')
  assert.equal(timingAfter([summer], '2027-05-05'), null)
  assert.equal(timingOn([], '2027-05-05'), null)
})

test('what is wrong is named with its set', () => {
  const check = (part: Partial<Timing>) => checkTimings([summer, { ...winter, ...part }])
  assert.equal(check({}), null)
  assert.match(check({ name: 'summer ' })!, /Two sets are called/)
  assert.match(check({ from_month: 3 })!, /Two sets start on 1 March/)
  assert.match(check({ from_month: 2, from_day: 30 })!, /date that exists/)
  assert.equal(check({ from_month: 2, from_day: 29 }), null)
  assert.match(check({ day_end: '08:00' })!, /ends before it starts/)
  assert.match(check({ day_start: '09:10' })!, /Winter: period 1 starts before/)
  assert.match(check({ day_end: '14:40' })!, /last period ends after/)
  assert.match(check({ periods: COMMON_DAY.slice(0, 7) })!, /same number of periods/)
  assert.match(check({ periods: [{ start: '09:00', end: '' }, ...COMMON_DAY.slice(1)] })!, /Winter: Enter both times of period 1/)
  assert.match(checkTimings([])!, /between 1 and 4/)
})

test('periods are worked out from the first one', () => {
  assert.deepEqual(planPeriods(planOf(COMMON_DAY), 8), COMMON_DAY)
  assert.deepEqual(planPeriods({ start: '08:00', length: 35, breakAfter: 0, breakLength: 20 }, 2), [{ start: '08:00', end: '08:35' }, { start: '08:35', end: '09:10' }])
  assert.equal(planPeriods({ start: '20:00', length: 60, breakAfter: 0, breakLength: 0 }, 8), null)
  assert.equal(planPeriods({ start: '08:00', length: 0, breakAfter: 0, breakLength: 0 }, 8), null)
})

test('the public sees one line while the hours are the same all year', () => {
  assert.deepEqual(publicHours([summer, winter]), ['9:00 am to 2:50 pm'])
  assert.deepEqual(publicHours([winter, { ...summer, day_start: '08:00' }]), ['Summer, from 1 March: 8:00 am to 2:50 pm', 'Winter, from 1 November: 9:00 am to 2:50 pm'])
})
