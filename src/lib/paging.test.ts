import assert from 'node:assert/strict'
import { test } from 'node:test'
import { address, matches, pageNumbers, readPage, searchOf, slicePage, span } from './paging.ts'

test('reads the page of an address', () => {
  assert.equal(readPage({ page: '3' }), 3)
  for (const page of ['0', '-1', '1.5', 'x', '', '12345', ['2', '3'], undefined]) assert.equal(readPage({ page }), 1)
  assert.equal(readPage({ past: '2' }, 'past'), 2)
  assert.equal(searchOf({ q: '  Asha ' }), 'Asha')
  assert.equal(searchOf({ q: ['a', 'b'] }), '')
})

test('cuts a list into pages', () => {
  assert.deepEqual(span(2, 50), [50, 99])
  const all = [1, 2, 3, 4, 5]
  assert.deepEqual(slicePage(all, 2, 2), { rows: [3, 4], page: 2 })
  assert.deepEqual(slicePage(all, 9, 2), { rows: [5], page: 3 })
  assert.deepEqual(slicePage([], 4, 2), { rows: [], page: 1 })
})

test('offers the ends and the neighbours', () => {
  assert.deepEqual(pageNumbers(1, 2), [1, 2])
  assert.deepEqual(pageNumbers(1, 10), [1, 2, null, 10])
  assert.deepEqual(pageNumbers(3, 5), [1, 2, 3, 4, 5])
  assert.deepEqual(pageNumbers(6, 12), [1, null, 5, 6, 7, null, 12])
  assert.deepEqual(pageNumbers(4, 12), [1, 2, 3, 4, 5, null, 12])
  assert.deepEqual(pageNumbers(12, 12), [1, null, 11, 12])
})

test('writes addresses without empty filters', () => {
  assert.equal(address('/x', { q: '', page: 1 }), '/x')
  assert.equal(address('/x', { q: 'a b', kind: null, page: 2 }), '/x?q=a+b&page=2')
  assert.equal(address('/x', { page: 2, past: 1 }, 'past'), '/x?page=2')
})

test('searches with every word', () => {
  assert.ok(matches('', 'Asha'))
  assert.ok(matches('rai asha', 'Asha Rai', null))
  assert.ok(!matches('asha x', 'Asha Rai'))
})
