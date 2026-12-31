import assert from 'node:assert/strict'
import test from 'node:test'
import { addRegisters, count, dayLabel, examsAhead, type Register } from './today.ts'

const row = (section_id: string, students: number, present: number, absent = 0, late = 0, excused = 0): Register => ({ section_id, class_name: 'Class 1', section_name: section_id, students, present, absent, late, excused })

test('registers are added up', () => {
  const sums = addRegisters([row('A', 200, 198, 1, 1), row('B', 20, 0), row('C', 0, 0)])
  assert.equal(sums.share, 99)
  assert.equal(sums.marked, 200)
  // An empty section has no register to take.
  assert.deepEqual(sums.unmarked.map(({ section_id }) => section_id), ['B'])
  assert.equal(addRegisters([row('A', 5, 3, 0, 0, 2)]).share, 60)
  assert.equal(addRegisters([row('A', 5, 0)]).share, null)
})

test('each exam is one line at its next paper', () => {
  const exam = (id: string, paper_date: string) => ({ paper_date, exams: { id, name: `Exam ${id}` } })
  assert.deepEqual(examsAhead([exam('a', '2027-01-06'), exam('b', '2027-01-05'), exam('a', '2027-01-04')]), [
    { day: '2027-01-04', text: 'Exam a, exams until 6 January 2027', href: '/exams/a' },
    { day: '2027-01-05', text: 'Exam b, exam', href: '/exams/b' },
  ])
})

test('days and counts read well', () => {
  assert.equal(dayLabel('2027-01-01', '2026-12-31'), 'Tomorrow')
  assert.equal(dayLabel('2026-12-31', '2026-12-31'), 'Today')
  assert.match(dayLabel('2027-01-04', '2026-12-31'), /^Mon,? 4 Jan$/)
  assert.equal(count(1, 'student'), '1 student')
  assert.equal(count(2, 'person', 'people'), '2 people')
})
