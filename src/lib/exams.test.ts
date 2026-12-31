import assert from 'node:assert/strict'
import test from 'node:test'
import { checkGrades, checkPapers, clock, describeMissing, describePapers, gradeFor, outcome, parseMark, passes, percent, showMark } from './exams.ts'

const GRADES = [{ grade: 'A', from: 91 }, { grade: 'B', from: 33 }, { grade: 'E', from: 0 }]

test('percentages are never rounded up into the next grade', () => {
  assert.equal(percent(90.99, 100), 90.99)
  assert.equal(percent(272.99, 300), 90.99)
  assert.equal(percent(273, 300), 91)
  assert.equal(percent(1, 3), 33.33)
  assert.equal(percent(0, 0), null)
  assert.equal(gradeFor(percent(272.99, 300), GRADES), 'B')
  assert.equal(gradeFor(91, GRADES), 'A')
  assert.equal(gradeFor(0, GRADES), 'E')
  assert.equal(gradeFor(null, GRADES), '')
})

test('a paper is passed at the pass mark', () => {
  assert.equal(passes({ status: 'Marked', marks: 16.5 }, 50, 33), true)
  assert.equal(passes({ status: 'Marked', marks: 16.49 }, 50, 33), false)
  assert.equal(passes({ status: 'Absent', marks: null }, 50, 0), false)
  assert.equal(passes({ status: 'Exempt', marks: null }, 50, 33), true)
  assert.equal(passes(undefined, 50, 0), false)
})

test('marks are read as typed', () => {
  assert.equal(parseMark(' 41.5 ', 50), 41.5)
  assert.equal(parseMark('0', 50), 0)
  assert.equal(parseMark('50', 50), 50)
  for (const bad of ['', '50.5', '-1', '4.555', 'AB', '1e1', '4,5']) assert.equal(parseMark(bad, 50), null, bad)
  assert.equal(showMark({ status: 'Marked', marks: 0 }), '0')
  assert.equal(showMark({ status: 'Absent', marks: null }), 'Absent')
  assert.equal(showMark(undefined), '')
})

test('outcomes', () => {
  assert.equal(outcome({ missing: 1, maximum: 50, passed: true }), 'Incomplete')
  assert.equal(outcome({ missing: 0, maximum: 0, passed: false }), 'Exempt')
  assert.equal(outcome({ missing: 0, maximum: 50, passed: true }), 'Passed')
  assert.equal(outcome({ missing: 0, maximum: 50, passed: false }), 'Not passed')
})

test('grades are sorted and cover everyone', () => {
  assert.deepEqual(checkGrades([{ grade: 'E', from: '0' }, { grade: '', from: '' }, { grade: ' A ', from: '91' }]), { grades: [{ grade: 'A', from: 91 }, { grade: 'E', from: 0 }] })
  for (const rows of [[], [{ grade: 'A', from: '10' }], [{ grade: 'A', from: '0' }, { grade: 'a', from: '5' }], [{ grade: 'A', from: '0' }, { grade: 'B', from: '0' }], [{ grade: '', from: '0' }], [{ grade: 'A', from: '101' }]]) {
    assert.ok('error' in checkGrades(rows), JSON.stringify(rows))
  }
})

test('papers are checked by name', () => {
  const names = { e: 'English', m: 'Maths' }
  const paper = (subject: string, more = {}) => ({ subject, max: '100', date: '', start: '', end: '', ...more })
  const error = (...papers: ReturnType<typeof paper>[]) => { const result = checkPapers(papers, names); return 'error' in result ? result.error : null }
  assert.deepEqual(checkPapers([paper('e')], names), { papers: [{ subject: 'e', max: 100, date: null, start: null, end: null }] })
  assert.equal(error(paper('e', { max: '0' })), 'Enter the maximum marks for English, up to 1000.')
  assert.equal(error(paper('e', { date: '2027-02-30' })), 'Check the date of English.')
  assert.equal(error(paper('e', { start: '09:00' })), 'Choose the date of English, or clear its time.')
  assert.equal(error(paper('e', { date: '2027-03-01', start: '10:00', end: '09:00' })), 'English ends before it starts.')
  const at = (start: string, end: string) => ({ date: '2027-03-01', start, end })
  assert.equal(error(paper('e', at('09:00', '11:00')), paper('m', at('10:00', '12:00'))), 'Maths and English are at the same time.')
  assert.equal(error(paper('e', at('09:00', '')), paper('m', at('09:00', ''))), 'Maths and English are at the same time.')
  assert.equal(error(paper('e', at('09:00', '11:00')), paper('m', at('11:00', '12:00'))), null)
  assert.equal(error(paper('e', { date: '2027-03-01' }), paper('m', { date: '2027-03-01' })), null)
})

test('progress in words', () => {
  assert.equal(clock('09:30:00'), '9:30 am')
  assert.equal(clock('12:00:00'), '12:00 pm')
  assert.equal(describePapers([{ missing: 0 }, { missing: 3 }]), '1 of 2 papers needs marks')
  assert.equal(describePapers([{ missing: 0 }]), 'All marks are in')
  assert.equal(describeMissing(1, 30), '1 student left')
  assert.equal(describeMissing(30, 30), 'No marks yet, 30 students')
})
