import assert from 'node:assert/strict'
import test from 'node:test'
import { axis, isEmpty, linePieces, pieParts, ring, share, shortValue, showValue, shownLabels } from './charts.ts'

test('amounts are written in lakhs and crores', () => {
  assert.equal(shortValue(250000, 'money'), '₹2.5 L')
  assert.equal(shortValue(12500000, 'money'), '₹1.25 Cr')
  assert.equal(shortValue(25000, 'money'), '₹25K')
  assert.equal(shortValue(9500, 'money'), '₹9,500')
  assert.equal(shortValue(95, 'percent'), '95%')
  assert.equal(showValue(-1200, 'money'), '−₹1,200')
  assert.equal(showValue(91.25, 'percent'), '91.3%')
})

test('an axis has round numbers and covers every value', () => {
  assert.deepEqual(axis([58200, 18000], 'money'), [0, 20000, 40000, 60000])
  assert.deepEqual(axis([], 'number'), [0, 1])
  assert.deepEqual(axis([0], 'money').at(0), 0)
  assert.deepEqual(axis([3, 1], 'number'), [0, 1, 2, 3])
  for (const values of [[97.1, 88], [100, 100], [93.3], [0.4]]) {
    const ticks = axis(values, 'percent', false)
    assert.ok(ticks[0] <= Math.min(...values) && ticks.at(-1)! >= Math.max(...values) && ticks.at(-1)! <= 100 && ticks.length > 1, `${values}: ${ticks}`)
  }
  assert.ok(axis([1, 999999], 'money').length <= 6)
})

test('a pie folds its small parts and keeps given colours', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ name: `K${i}`, value: i + 1 }))
  const parts = pieParts(many)
  assert.equal(parts.length, 6)
  assert.deepEqual(parts.at(-1), { name: 'Everything else', value: 10, tone: 'quiet' })
  assert.equal(parts.reduce((all, { value }) => all + value, 0), 45)
  assert.deepEqual(pieParts([{ name: 'Absent', value: 2, tone: 'closed' }, { name: 'Present', value: 9, tone: 'open' }, { name: 'Late', value: 0, tone: 'wait' }]).map(({ name }) => name), ['Absent', 'Present'])
  assert.equal(share(1, 3), 33.3)
  assert.equal(share(1, 0), 0)
})

test('a part that is the whole pie is still drawn', () => {
  assert.equal(ring(0, 1, 100, 20).match(/M /g)?.length, 2)
  assert.ok(!/NaN/.test(ring(0.2, 0.8, 100, 20)))
})

test('labels and gaps in a line', () => {
  assert.deepEqual([...shownLabels(10, 4)], [0, 3, 6, 9])
  assert.deepEqual([...shownLabels(3, 6)], [0, 1, 2])
  assert.deepEqual(linePieces([1, 2, null, 3], 0, 4).map((piece) => piece.length), [2, 1])
})

test('a chart without figures is empty', () => {
  assert.ok(isEmpty({ kind: 'donut', title: '', unit: 'money', parts: [{ name: 'a', value: 0 }] }))
  assert.ok(isEmpty({ kind: 'columns', title: '', unit: 'money', labels: ['a'], series: [{ name: 'a', tone: 1, values: [0] }] }))
  assert.ok(!isEmpty({ kind: 'line', title: '', unit: 'percent', labels: ['a'], series: [{ name: 'a', tone: 1, values: [0] }] }))
})
