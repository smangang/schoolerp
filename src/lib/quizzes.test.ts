import assert from 'node:assert/strict'
import test from 'node:test'
import { checkQuiz, keptKey, quizOfKey, readKept, readSent } from './quizzes.ts'

const sum = { text: ' 2 + 2 ', options: [' 3', '4 '], answer: 1, why: '' }

test('a quiz is tidied and checked', () => {
  assert.deepEqual(checkQuiz('  Sums   1 ', [sum]), { title: 'Sums 1', questions: [{ text: '2 + 2', options: ['3', '4'], answer: 1, why: '' }] })
  const wrong = (questions: unknown, message: RegExp, title: unknown = 'Sums') => {
    const result = checkQuiz(title, questions)
    assert.ok('error' in result)
    assert.match(result.error, message)
  }
  wrong([sum], /title/, ' ')
  wrong([sum], /title/, 5)
  wrong([], /Add a question/)
  wrong('x', /Add a question/)
  wrong(Array(51).fill(sum), /up to 50/)
  wrong([sum, null], /Question 2 is not complete/)
  wrong([{ ...sum, text: '' }], /Question 1 has no text/)
  wrong([{ ...sum, options: ['4'] }], /2 to 5/)
  wrong([{ ...sum, options: ['4', ' '] }], /empty answer/)
  wrong([{ ...sum, options: ['4', '4 '] }], /same answer twice/)
  for (const answer of [2, -1, 0.5, null, '1']) wrong([sum, { ...sum, answer }], /right answer of question 2/)
  wrong([{ ...sum, why: 'x'.repeat(501) }], /explanation/)
})

test('answers from a phone are read with care', () => {
  const sent = { attempt: 'a', version: 1, answers: [0, null, 4] }
  assert.deepEqual(readSent({ ...sent, more: 1 }), sent)
  for (const bad of [null, 'x', { ...sent, answers: [5] }, { ...sent, answers: ['1'] }, { ...sent, version: '1' }, { ...sent, attempt: 1 }]) assert.equal(readSent(bad), null)
  assert.deepEqual(readKept(JSON.stringify({ ...sent, title: 'Sums', finished: true })), { ...sent, title: 'Sums', finished: true })
  assert.equal(readKept(JSON.stringify(sent))?.finished, false)
  for (const bad of [null, '', '{', '[]', '{}']) assert.equal(readKept(bad), null)
})

test('kept answers belong to one student', () => {
  assert.equal(quizOfKey(keptKey('s1', 'q1'), 's1'), 'q1')
  assert.equal(quizOfKey(keptKey('s1', 'q1'), 's2'), null)
  assert.equal(quizOfKey('theme', 's1'), null)
})
