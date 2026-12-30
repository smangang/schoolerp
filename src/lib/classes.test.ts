import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSectionNames, subjectCode, suggestYear, yearName } from './classes.ts'

test('sections can be typed in one go', () => {
  assert.deepEqual(parseSectionNames('A, B,c, a'), ['A', 'B', 'C'])
  assert.deepEqual(parseSectionNames('a b  c'), ['A', 'B', 'C'])
  assert.deepEqual(parseSectionNames('Red House, Blue  House,'), ['Red House', 'Blue House'])
  assert.deepEqual(parseSectionNames(' , '), [])
})

test('subject codes are short', () => {
  assert.equal(subjectCode('Mathematics', 'Theory'), 'MAT')
  assert.equal(subjectCode('Social Science', 'Theory'), 'SS')
  assert.equal(subjectCode('Physics', 'Practical'), 'PHY-P')
  assert.equal(subjectCode('ꯃꯩꯇꯩꯂꯣꯟ', 'Theory'), '')
})

test('the suggested school year runs from April to March', () => {
  assert.deepEqual(suggestYear('2026-12-30'), { start: '2026-04-01', end: '2027-03-31' })
  assert.deepEqual(suggestYear('2027-03-31'), { start: '2026-04-01', end: '2027-03-31' })
  assert.deepEqual(suggestYear('2027-04-01'), { start: '2027-04-01', end: '2028-03-31' })
  assert.deepEqual(suggestYear('2026-12-30', '2027-03-31'), { start: '2027-04-01', end: '2028-03-31' })
  assert.equal(yearName('2026-04-01', '2027-03-31'), '2026-2027')
  assert.equal(yearName('2026-01-05', '2026-12-10'), '2026')
})
