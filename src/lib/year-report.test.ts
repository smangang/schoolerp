import assert from 'node:assert/strict'
import test from 'node:test'
import { checkWeights, division, hasLetter, nextClass, passRule, readRules, showYearMark, subjectPercent, yearOutcome, type YearRules } from './year-report.ts'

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
  assert.equal(showYearMark({ status: null, marks: null, max: 50 }), '?')
  assert.equal(showYearMark({ status: 'Marked', marks: 0, max: 50 }), '0')
  assert.equal(showYearMark({ status: 'Absent', marks: null, max: 50 }), 'Ab')
  assert.equal(yearOutcome({ missing: 1, full: 500, passed: true }), 'Incomplete')
  assert.equal(yearOutcome({ missing: 0, full: null, passed: false }), 'Exempt')
  assert.equal(yearOutcome({ missing: 0, full: 500, passed: false }), 'Not passed')
  assert.equal(nextClass({ next: null }), null)
  assert.equal(nextClass({ next: { class: 'Class VII', stays: false } }), 'Promoted to Class VII')
  assert.equal(nextClass({ next: { class: 'Class VI', stays: true } }), 'Stays in Class VI')
})

test('divisions at their limits', () => {
  const of500 = (total: number, passed = true, missing = 0) => division({ missing, full: 500, passed, score: Math.floor(total * 20) / 100 })
  assert.deepEqual([400, 399, 300, 299, 225, 224, 165].map((total) => of500(total)), ['Distinction', 'First division', 'First division', 'Second division', 'Second division', 'Third division', 'Third division'])
  assert.equal(of500(450, false), null)
  assert.equal(of500(450, true, 1), null)
  assert.ok(hasLetter({ total: 80, full: 100, passed: true }))
  assert.ok(!hasLetter({ total: 79, full: 100, passed: true }))
  assert.ok(!hasLetter({ total: 85, full: 100, passed: false }))
  assert.equal(subjectPercent({ total: 2, full: 3 }), 66.66)
  assert.equal(subjectPercent({ total: null, full: null }), null)
})

const form = (changes: Record<string, string> = {}) => {
  const fields: Record<string, string> = { pass: '33', total: '33', best: '5', 'type-0': 'Theory', 'full-0': '80', 'least-0': '26', 'type-1': 'Practical', 'full-1': '20', 'least-1': '7', 'grade-0': 'A', 'from-0': '60', 'grade-1': 'B', 'from-1': '0', show_total: 'on', activities: 'Sports\n\n Arts  and crafts \nSports', scale: 'A+, A,B', ...changes }
  return readRules('HigherSecondary', (name) => fields[name.replace('HigherSecondary-', '')] ?? '', ['English'])
}
test('the rules of a group of classes', () => {
  const good = form()
  assert.ok('rules' in good)
  assert.deepEqual(good.rules, {
    pass_percent: 33, part_passes: [{ type: 'Theory', full: 80, pass: 26 }, { type: 'Practical', full: 20, pass: 7 }], total_pass: 33, best_of: 5, always: ['English'], grades: [{ grade: 'A', from: 60 }, { grade: 'B', from: 0 }],
    show_grades: false, show_total: true, show_division: false, show_rank: false, activities: ['Sports', 'Arts and crafts'], scale: ['A+', 'A', 'B'],
  })
  const all = form({ total: '', best: '' })
  assert.ok('rules' in all && all.rules.total_pass === null && all.rules.best_of === null && !all.rules.always.length)
  for (const [changes, message] of [[{ pass: '' }, /^Classes XI and XII: enter the pass mark/], [{ total: '101' }, /total/], [{ best: '0' }, /how many/], [{ 'least-0': '81' }, /not above/], [{ 'full-1': '' }, /full marks/], [{ 'type-1': 'Theory', 'full-1': '80' }, /two pass marks for 80/], [{ 'from-1': '5' }, /lowest grade/], [{ scale: '' }, /grades for activities/]] as [Record<string, string>, RegExp][]) {
    const result = form(changes)
    assert.match('error' in result ? result.error : 'accepted', message)
  }
})

test('the pass rule in words', () => {
  const rules = { pass_percent: 33, total_pass: 33, best_of: 5, always: ['English', 'Manipuri'] } as YearRules
  assert.equal(passRule(rules, [{ type: 'Theory', full: 70, pass: 21 }, { type: 'Theory', full: 80, pass: 26 }, { type: 'Theory', full: 80, pass: 26 }, { type: 'Practical', full: 30, pass: 12 }]),
    'To pass: 26 of 80, 21 of 70 in theory and 12 of 30 in practical or internal marks, 33% in each subject, 33% in total. The total is made of English, Manipuri and the best others, 5 subjects in all.')
  assert.equal(passRule({ ...rules, total_pass: null, best_of: null }, [{ type: 'Theory', full: 100, pass: 33 }]), 'To pass: 33% in each subject.')
})
