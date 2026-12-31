import assert from 'node:assert/strict'
import test from 'node:test'
import { checkWeights, showYearMark, yearOutcome } from './year-report.ts'

test('weights make 100', () => {
  const rows = (...weights: string[]) => weights.map((weight, i) => ({ exam: `e${i}`, weight }))
  assert.deepEqual(checkWeights(rows('20', '', ' 80 ', '0')), { weights: { e0: 20, e2: 80 } })
  for (const [weights, message] of [[['', ''], /at least one/], [['50', '40'], /90%/], [['12.5', '87.5'], /whole/], [['-10', '110'], /whole/], [Array(7).fill('10'), /Up to 6/]] as [string[], RegExp][]) {
    const result = checkWeights(rows(...weights))
    assert.match('error' in result ? result.error : 'accepted', message)
  }
})

test('marks and outcomes read well', () => {
  assert.equal(showYearMark(undefined), '–')
  assert.equal(showYearMark({ status: null, marks: null, max: 50 }), 'Not entered')
  assert.equal(showYearMark({ status: 'Marked', marks: 0, max: 50 }), '0/50')
  assert.equal(showYearMark({ status: 'Absent', marks: null, max: 50 }), 'Absent')
  assert.equal(yearOutcome({ missing: 1, score: 40, passed: true }), 'Incomplete')
  assert.equal(yearOutcome({ missing: 0, score: null, passed: false }), 'Exempt')
  assert.equal(yearOutcome({ missing: 0, score: 40, passed: false }), 'Not passed')
})
