import assert from 'node:assert/strict'
import test from 'node:test'
import { balance, categoryChoices, checkExpense, expenseNo, monthEnd, monthsBack } from './expenses.ts'

const NOW = '2026-12-31'
const GOOD = { spent_on: NOW, category: 'Repairs', paid_to: ' Ram   Electricals ', amount: '1,200.50', paid_by: 'Cheque', reference: '', note: 'a\r\nb ' }
const form = (fields: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries({ ...GOOD, ...fields })) data.set(key, value); return data }

test('an expense is tidied', () => {
  assert.deepEqual(checkExpense(form({}), NOW), { value: { spent_on: NOW, category: 'Repairs', paid_to: 'Ram Electricals', amount: 1200.5, paid_by: 'Cheque', reference: null, note: 'a\nb' } })
  const own = checkExpense(form({ category: '+', new_category: ' Hostel  food ' }), NOW)
  assert.equal('value' in own && own.value.category, 'Hostel food')
})

test('wrong expenses are refused', () => {
  const wrong: Record<string, string>[] = [{ spent_on: '2027-01-01' }, { spent_on: '0026-12-31' }, { spent_on: '2026-02-30' }, { category: '' }, { category: '+' }, { category: 'x'.repeat(41) }, { paid_to: ' ' },
    { amount: '0' }, { amount: '-5' }, { amount: '1.234' }, { amount: '' }, { paid_by: 'Razorpay' }, { reference: 'x'.repeat(61) }, { note: 'x'.repeat(501) }]
  for (const bad of wrong) {
    assert.ok('error' in checkExpense(form(bad), NOW), JSON.stringify(bad))
  }
})

test('kinds are listed once, in the school\'s spelling', () => {
  const list = categoryChoices(['repairs', 'Hostel food'])
  assert.ok(list.includes('Hostel food') && list.includes('repairs') && !list.includes('Repairs'))
})

test('months and amounts', () => {
  assert.equal(monthsBack(12, NOW), '2026-01-01')
  assert.equal(monthsBack(12, '2027-03-15'), '2026-04-01')
  assert.equal(monthEnd('2028-02'), '2028-02-29')
  assert.equal(monthEnd('2026-12'), '2026-12-31')
  assert.equal(balance(-1200.5), '−₹1,200.50')
  assert.equal(balance(0), '₹0')
  assert.equal(expenseNo(7), 'E00007')
})
