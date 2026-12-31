import assert from 'node:assert/strict'
import test from 'node:test'
import { nameSome, setupSteps, setupSummary, type SetupFacts } from './setup.ts'

const EMPTY: SetupFacts = {
  finished_at: null, skipped: [], address: false, phone: false, year: false, sections: 0, no_subjects: [], teachers: 0, no_class_teacher: [], students: 0, no_section: 0, periods: 0,
  no_lessons: [], no_fees: [], holidays: 0, backup: false, logo: false, internet: false, whatsapp: false, online_payments: false, cloud: false,
}
const FULL: SetupFacts = { ...EMPTY, address: true, phone: true, year: true, sections: 2, teachers: 1, students: 5, periods: 8, holidays: 3, backup: true }
const open = (facts: SetupFacts) => setupSteps(facts).filter(({ state }) => state === 'open').map(({ key }) => key)

test('a new school has everything ahead', () => {
  const steps = setupSteps(EMPTY)
  assert.equal(open(EMPTY).length, steps.length, 'nothing counts as done because a list is still empty')
  assert.deepEqual(setupSummary(steps), { settled: 0, total: 12, next: steps[0] })
  assert.ok(steps.every(({ left }) => left === null))
})

test('a complete school has nothing left', () => {
  assert.deepEqual(open(FULL), [])
  assert.equal(setupSummary(setupSteps(FULL)).next, null)
})

test('what is missing is named', () => {
  const steps = setupSteps({ ...FULL, phone: false, no_section: 1, no_subjects: ['Class 1', 'Class 2', 'Class 3', 'Class 4'] })
  const left = Object.fromEntries(steps.map(({ key, left }) => [key, left]))
  assert.equal(left.details, 'The phone number is missing')
  assert.equal(left.students, '1 student has no section')
  assert.equal(left.subjects, 'No subjects yet: Class 1, Class 2, Class 3 and 1 more')
  assert.equal(nameSome(['A', 'B', 'C']), 'A, B, C')
})

test('only what a school can do without is skipped', () => {
  assert.deepEqual(open({ ...FULL, holidays: 0, students: 0, skipped: ['holidays', 'students'] }), ['students'])
  assert.equal(setupSteps({ ...FULL, skipped: ['holidays'] }).find(({ key }) => key === 'holidays')!.state, 'done')
})
