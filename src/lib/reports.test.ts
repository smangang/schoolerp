import assert from 'node:assert/strict'
import test from 'node:test'
import * as r from './reports.ts'
import { workbook } from './xlsx.ts'

const money: r.MoneyData = {
  receipts: 3, months: [{ month: '2026-12', fees: 1000.1, spent: 1200 }, { month: '2027-01', fees: 500.2, spent: 0 }],
  modes: [{ name: 'Cash', total: 1000.1 }, { name: 'Razorpay', total: 500.2 }], heads: [{ name: 'Tuition', total: 1500.3 }], categories: [{ name: 'Water', total: 1200 }],
  billed: { due: 2000, discount: 500, paid: 750, balance: 750 },
}
const counts = { present: 8, late: 1, absent: 1, excused: 0 }
const exam: r.ExamData = {
  id: 'x', name: 'Half-yearly examination of all the classes', term: 'Term 1', published_at: '2027-01-01', pass_percent: 33, subjects: [{ name: 'English', average: 60 }], grades: [{ name: 'A', students: 3 }],
  sections: [{ name: '1 A', class_name: '1', students: 4, complete: 3, passed: 3, average: 70, best: 90 }, { name: '1 B', class_name: '1', students: 1, complete: 1, passed: 0, average: 30, best: 30 }, { name: '1 C', class_name: '1', students: 2, complete: 0, passed: 0, average: null, best: null }],
}
const value = ({ figures }: r.Report, label: string) => figures.find((one) => one.label === label)?.value

test('money adds up, and a discount is not counted as unpaid', () => {
  const report = r.moneyReport(money)
  assert.equal(value(report, 'Fees taken'), 1500.3)
  assert.equal(value(report, 'Left over'), 300.3)
  assert.equal(value(report, 'Due bills paid'), 50)
  assert.deepEqual(report.tables[0].rows[0], ['December 2026', 1000.1, 1200, -199.9])
  assert.equal(r.moneyReport({ ...money, billed: { due: 0, discount: 0, paid: 0, balance: 0 } }).figures[3].value, null)
})

test('exam averages weigh sections by their students', () => {
  const report = r.examsReport([exam, exam])
  assert.equal(value(report, 'Average'), 60)
  assert.equal(value(report, 'Passed'), 75)
  assert.equal(r.examsReport([]).empty, 'No exam results were published in these days.')
  const chart = report.charts[0]
  assert.ok(chart.kind === 'bars' && chart.rows.length === 2, 'a section without results has no bar')
})

test('attendance is by day for a while and by month for longer', () => {
  const day = (i: number) => ({ day: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), ...counts })
  assert.equal(r.attendanceChart([day(0), day(1)]).kind, 'line')
  const long = r.attendanceChart(Array.from({ length: 60 }, (_, i) => day(i)))
  assert.ok(long.kind === 'columns' && long.labels.join() === 'Oct,Nov' && long.series[0].values[0] === 90)
  assert.equal(r.inSchool({ present: 0, late: 0, absent: 0, excused: 0 }), null)
})

test('the board gets no names, and unknown reports are dropped', () => {
  assert.ok(!r.BOARD.includes('owing'))
  const days = { from: '2026-04-01', to: '2026-12-31' }, now = '2027-01-01'
  assert.deepEqual(r.daysOf(['dues', 'owing'], days, now), { from: now, to: now })
  assert.deepEqual(r.daysOf(['dues', 'money'], days, now), days)
  assert.deepEqual(r.pickReports(['exams', 'money', 'money', 'toString']), ['money', 'exams'])
  assert.equal(r.isReport('constructor'), false)
})

test('the choices of days', () => {
  const all = r.periods({ name: '2026-2027', start_date: '2026-04-01' }, '2027-01-15')
  assert.deepEqual(all.map(({ from, to }) => `${from} ${to}`), ['2026-04-01 2027-01-15', '2027-01-01 2027-01-15', '2026-12-01 2026-12-31', '2026-11-01 2027-01-15', '2026-02-01 2027-01-15'])
  assert.equal(r.periods({ name: 'Next', start_date: '2027-04-01' }, '2027-01-15').length, 4)
})

test('every sheet of the workbook has a name of its own', () => {
  const reports = [r.moneyReport(money), r.duesReport({ classes: [], ages: { not_due: 0, month: 0, quarter: 0, older: 0 } }), r.studentsReport({ classes: [], admissions: { Inquiry: 2 }, left: 0 }), r.attendanceReport({ days: [], sections: [] }), r.examsReport([exam, exam]), r.owingReport([])]
  const sheets = r.reportSheets(reports, { from: '2027-01-01', to: '2027-01-02' })
  const names = sheets.map(({ name }) => name.slice(0, 31).toLowerCase())
  assert.equal(new Set(names).size, names.length)
  assert.ok(workbook(sheets).length > 1000)
  assert.ok(!reports.some(({ figures }) => figures.some((one) => Number.isNaN(one.value))))
})
