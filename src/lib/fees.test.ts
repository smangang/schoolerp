import assert from 'node:assert/strict'
import test from 'node:test'
import { amountInWords, billName, money, parseMoney, receiptNo, spread, sum, yearMonths } from './fees.ts'

test('money is written and read the Indian way', () => {
  assert.equal(money(120500), '₹1,20,500')
  assert.equal(money(1200.5), '₹1,200.50')
  assert.equal(parseMoney(' ₹1,20,500.50 '), 120500.5)
  for (const bad of ['', '-5', '1.234', 'ten', '1e5', '.5']) assert.equal(parseMoney(bad), null, bad)
  assert.equal(sum([0.1, 0.2, 1000.15]), 1000.45)
})

test('a payment fills the oldest bills first and never more than is owed', () => {
  const bills = [{ id: 'a', balance: 500.1 }, { id: 'b', balance: 300.2 }]
  assert.deepEqual(spread(600, bills), [{ bill: 'a', amount: 500.1 }, { bill: 'b', amount: 99.9 }])
  assert.deepEqual(spread(500.1, bills), [{ bill: 'a', amount: 500.1 }])
  assert.deepEqual(spread(800.3, bills), [{ bill: 'a', amount: 500.1 }, { bill: 'b', amount: 300.2 }])
  assert.equal(spread(800.31, bills), null)
})

test('bills say which months they are for', () => {
  assert.equal(billName({ title: 'Tuition', frequency: 'Monthly', month_year: '2027-01' }), 'Tuition, January 2027')
  assert.equal(billName({ title: 'Exam', frequency: 'Quarterly', month_year: '2026-11' }), 'Exam, November to January 2027')
  assert.equal(billName({ title: 'Old dues', frequency: null, month_year: null }), 'Old dues')
  assert.equal(receiptNo(42), 'R00042')
})

test('a school year lists its months', () => {
  const months = yearMonths('2026-04-01', '2027-03-31')
  assert.equal(months.length, 12)
  assert.deepEqual([months[0], months[11]], ['2026-04', '2027-03'])
  assert.equal(yearMonths('2027-01-01', '2027-12-31').at(-1), '2027-12')
})

test('amounts in words use lakh and crore', () => {
  assert.equal(amountInWords(500), 'Rupees five hundred only')
  assert.equal(amountInWords(120045.5), 'Rupees one lakh twenty thousand forty-five and fifty paise only')
  assert.equal(amountInWords(30000019), 'Rupees three crore nineteen only')
})
