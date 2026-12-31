import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeMove, describePlace, isChoice } from './next-year.ts'

const id = '0123abcd-0000-4000-8000-000000000001'

test('knows the choices', () => {
  for (const choice of ['', 'stay', 'leave', `${id}|`, `${id}|${id}`]) assert.ok(isChoice(choice), choice)
  for (const choice of [null, 'up', id, `|${id}`, `${id}|x`, `${id}|${id}|`]) assert.equal(isChoice(choice), false)
})

test('says what will happen', () => {
  assert.equal(describeMove({ up: 412, stay: 3, leave: 38 }), '412 students move up, 3 stay in the same class and 38 leave the school.')
  assert.equal(describeMove({ up: 1, stay: 0, leave: 1 }), '1 student moves up and 1 leaves the school.')
  assert.equal(describeMove({ up: 0, stay: 2, leave: 0 }), '2 students stay in the same class.')
  assert.equal(describeMove({ up: 0, stay: 0, leave: 0 }), 'There are no students to move.')
  assert.equal(describeMove({ up: 12, stay: 1, leave: 3 }, true), '12 students moved up, 1 stayed in the same class and 3 left the school.')
  assert.equal(describePlace({ to: 'Class 2 A', leaves: false, stays: false }), 'Goes to Class 2 A')
  assert.equal(describePlace({ to: 'Class 1 A', leaves: false, stays: true }), 'Stays in Class 1 A')
  assert.equal(describePlace({ to: null, leaves: true, stays: false }), 'Leaves the school')
})
