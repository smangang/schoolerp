import { today } from '@/lib/dates'
import { readDays } from '@/lib/day-range'
import { expenseNo, PAID_BY_LABEL } from '@/lib/expenses'
import { sum } from '@/lib/fees'
import { refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import { getExpenses } from '../data'

export async function GET(request: Request) {
  const refused = await refuseFile('super_admin', 'accountant')
  if (refused) return refused
  const params = new URL(request.url).searchParams
  const { from, to, problem } = readDays((key) => params.get(key), `${today().slice(0, 7)}-01`)
  if (problem) return new Response(problem, { status: 400 })
  const kind = params.get('kind')
  const rows = (await getExpenses(from, to)).filter(({ category }) => !kind || category === kind)
  const valid = rows.filter(({ removed }) => !removed)
  return xlsxResponse(`Expenses ${from === to ? from : `${from} to ${to}`}`, [{
    name: 'Expenses',
    columns: [
      { name: 'Expense', width: 11 }, { name: 'Paid on', kind: 'date' }, { name: 'Paid to', width: 30 }, { name: 'For', width: 24 }, { name: 'Paid by', width: 15 }, { name: 'Bill, cheque or UPI number', width: 27 }, { name: 'Note', width: 36 }, { name: 'Bill attached', width: 14 },
      { name: 'Amount (₹)', kind: 'money', total: true }, { name: 'Removed (₹)', kind: 'money', total: true },
    ],
    rows: rows.map((row) => [expenseNo(row.expense_no), row.spent_on, row.paid_to, row.category, PAID_BY_LABEL[row.paid_by], row.reference, row.note, row.bills ? 'Yes' : 'No', row.removed ? null : row.amount, row.removed ? row.amount : null]),
  }, {
    name: 'What it was for',
    columns: [{ name: 'For', width: 30 }, { name: 'Amount (₹)', kind: 'money', total: true }],
    rows: [...new Set(valid.map(({ category }) => category))].map((name) => [name, sum(valid.filter(({ category }) => category === name).map(({ amount }) => amount))] as [string, number]).sort((a, b) => b[1] - a[1]),
  }])
}
