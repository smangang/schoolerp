import assert from 'node:assert/strict'
import test from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import { readDays } from './day-range.ts'
import { columnName, serial, workbook } from './xlsx.ts'

test('columns and dates are named as Excel does', () => {
  assert.deepEqual([1, 26, 27, 52, 703].map(columnName), ['A', 'Z', 'AA', 'AZ', 'AAA'])
  assert.equal(serial('2026-12-31', 'date'), 46387)
  // Half past six in the evening in London is midnight in India.
  assert.equal(serial('2026-12-31T18:30:00Z', 'time'), 46388)
  assert.equal(serial('2026-12-31T06:30:00+00:00', 'time'), 46387.5)
})

test('a workbook holds the rows safely', () => {
  const files = unzipSync(workbook([{ name: 'Fees: [owed]/all', columns: [{ name: 'No' }, { name: 'Owed', kind: 'money', total: true }, { name: 'Day', kind: 'date' }], rows: [['007', 10.1, '2026-12-31'], ['=1+1 <&"\u0001\uD800', 20.2, null]] }]))
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml'])
  assert.match(strFromU8(files['xl/workbook.xml']), /name="Fees   owed  all"/)
  assert.match(sheet, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">007<\/t>/)
  assert.match(sheet, /=1\+1 &lt;&amp;&quot;<\/t>/)
  assert.match(sheet, /<c r="C2" s="3"><v>46387<\/v>/)
  assert.match(sheet, /<c r="B5" s="6"><f>SUBTOTAL\(109,B2:B3\)<\/f><v>30.3<\/v>/)
  assert.ok(!sheet.includes('r="C3"'), 'empty cells are left out')
  assert.equal(strFromU8(unzipSync(workbook([{ name: 'x', columns: [{ name: 'A', total: true }], rows: [] }]))['xl/worksheets/sheet1.xml']).includes('SUBTOTAL'), false)
})

test('days in an address', () => {
  const read = (fields: Record<string, unknown>) => readDays((key) => fields[key], '2026-12-01', '2026-12-31')
  assert.deepEqual(read({}), { from: '2026-12-01', to: '2026-12-31', problem: null })
  assert.deepEqual(read({ from: '2027-01-05', to: 'x' }), { from: '2027-01-05', to: '2027-01-05', problem: null })
  assert.match(read({ from: '2026-12-05', to: '2026-12-01' }).problem!, /after/)
  assert.match(read({ from: '2025-01-01' }).problem!, /one year/)
  assert.equal(read({ from: ['2026-12-05'] }).from, '2026-12-01')
})
