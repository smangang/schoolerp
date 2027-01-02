import assert from 'node:assert/strict'
import test from 'node:test'
import * as p from './payroll.ts'

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) for (const one of [value].flat()) data.append(key, one)
  return data
}
const person = { full_name: 'Gopi Das', kind: 'NonTeaching', job_title: 'Bus  driver', contract: 'Permanent', joined_on: '2024-06-01' }
const error = (result: object) => ('error' in result ? String(result.error) : '')

test('a staff record needs little, and numbers are tidied', () => {
  const plain = p.checkEmployee(form(person), '2027-01-02')
  assert.ok('value' in plain && plain.value.job_title === 'Bus driver' && plain.value.bank_account === null && !plain.value.pf)
  const full = p.checkEmployee(form({ ...person, bank_account: '1234 5678 90', bank_ifsc: 'sbin0001234', pan: 'abcde1234f', uan: '1234 5678 9012', pf: 'on' }), '2027-01-02')
  assert.ok('value' in full && full.value.bank_account === '1234567890' && full.value.bank_ifsc === 'SBIN0001234' && full.value.pan === 'ABCDE1234F' && full.value.pf)
  for (const wrong of [{ kind: 'x' } as Record<string, string>, { joined_on: '2024-02-30' }, { joined_on: '2222-10-01' }, { left_on: '2024-05-01' }, { bank_ifsc: 'SBIN1001234' }, { pan: '123' }, { uan: '12' }, { birth_date: '2030-01-01' }]) assert.ok(error(p.checkEmployee(form({ ...person, ...wrong }), '2027-01-02')), JSON.stringify(wrong))
})

test('salaries are whole rupees and empty rows are skipped', () => {
  const ok = p.checkSalary(form({ month: '2027-01', basic: '₹15,000', da: '', allowance_name: ['House rent', ''], allowance_amount: ['2000.00', ''] }))
  assert.ok('value' in ok)
  assert.deepEqual(ok.value, { starts: '2027-01-01', basic: 15000, da: 0, allowances: [{ name: 'House rent', amount: 2000 }], deductions: [] })
  assert.equal(p.salaryTotal(ok.value), 17000)
  assert.match(error(p.checkSalary(form({ month: '2027-01', basic: '15000.50' }))), /basic/)
  assert.match(error(p.checkSalary(form({ month: '2027-01', basic: '15000', allowance_name: '', allowance_amount: '5' }))), /name/)
})

test('tax slabs are sorted, and the other month is only kept when chosen', () => {
  const base = { pf_rate: '12', pf_employer_rate: '12%', pf_limit: '', slab_from: ['15000', '0'], slab_tax: ['200', '0'], slab_extra: ['300', ''] }
  const ok = p.checkSettings(form(base))
  assert.ok('value' in ok && ok.value.pf_limit === null)
  assert.deepEqual(ok.value.pt_slabs, [{ from: 0, tax: 0 }, { from: 15000, tax: 200 }])
  const other = p.checkSettings(form({ ...base, pt_extra_month: '2' }))
  assert.ok('value' in other && other.value.pt_slabs[1].extra === 300)
  assert.match(error(p.checkSettings(form({ ...base, slab_from: ['0', '0'] }))), /same/)
  assert.match(error(p.checkSettings(form({ ...base, pf_rate: '120' }))), /PF/)
})

test('unpaid days in halves, and empty means what the portal found', () => {
  const ok = p.checkSlip(form({ unpaid: '' }))
  assert.ok('value' in ok && ok.value.unpaid === null)
  const half = p.checkSlip(form({ unpaid: '1.5' }))
  assert.ok('value' in half && half.value.unpaid === 1.5)
  for (const unpaid of ['-1', '32', '0.3', 'x']) assert.ok(error(p.checkSlip(form({ unpaid }))), unpaid)
})

test('a payment lies between the month and today', () => {
  const slip = '00000000-0000-4000-8000-000000000001', base = { slip, method: 'Cash', paid_on: '2026-12-31' }
  assert.ok('value' in p.checkPayment(form(base), '2026-12', '2027-01-02'))
  for (const wrong of [{ paid_on: '2026-11-30' }, { paid_on: '2027-01-03' }, { slip: [slip, slip] }, { method: 'Gold' }]) assert.ok(error(p.checkPayment(form({ ...base, ...wrong }), '2026-12', '2027-01-02')))
})

test('months follow each other', () => {
  assert.deepEqual(p.nextMonths([], '2027-01-02'), ['2026-12', '2026-11', '2026-10', '2027-01'])
  assert.deepEqual(p.nextMonths([], '2027-01-28'), ['2027-01', '2026-12', '2026-11', '2026-10'])
  assert.deepEqual(p.nextMonths([{ month: '2026-11-01', status: 'Approved' }], '2027-01-02'), ['2026-12', '2027-01'])
  assert.deepEqual(p.nextMonths([{ month: '2026-12-01', status: 'Draft' }], '2027-01-02'), [])
})

test('what stands out is said', () => {
  const slip = { days: 30, net: 10, extras: [], earnings: [{ name: 'Basic', full: 100, amount: 100 }], person: { account: '1', ifsc: 'A' } } as unknown as p.Payslip
  assert.deepEqual(p.remarks(slip, slip), [])
  assert.deepEqual(p.remarks({ ...slip, days: 28.5, net: -1, earnings: [{ name: 'Basic', full: 120, amount: 120 }], person: { ...slip.person, account: '2' } }, slip), ['More is held back than earned', 'Paid for 28.5 of 30 days', 'Bank account changed', 'Salary raised'])
  assert.equal(p.standing({ status: 'Approved', unpaid: 2, people: 5 }), 'Approved, 2 not paid yet')
})

test('the register has a column for each kind of pay', () => {
  const person = { no: 1, name: 'A', kind: 'Teaching', job: 'Teacher' }
  const slips = [
    { person, days: 30, gross: 110, net: 95, earnings: [{ name: 'Basic', amount: 100 }, { name: 'Bus', amount: 10 }], deductions: [{ name: 'Bus', amount: 5 }, { name: 'PF', amount: 10 }] },
    { person, days: 30, gross: 160, net: 160, earnings: ['Basic', 'B', 'C', 'D'].map((name) => ({ name, amount: 40 })), deductions: [] },
  ] as unknown as p.Payslip[]
  for (const wide of [true, false]) {
    const { columns, rows } = p.register(slips, wide), names = columns.map(({ name }) => name)
    assert.equal(new Set(names).size, names.length)
    assert.ok(rows.every((row) => row.length === columns.length))
    assert.equal(rows[0][names.indexOf('Bus, held back (₹)')], 5)
    assert.equal(rows[0][names.indexOf('To be paid (₹)')], 95)
  }
  const paper = p.register(slips, false), other = paper.columns.findIndex(({ name }) => name === 'Other pay (₹)')
  assert.equal(paper.rows[1][other], 80)
})
