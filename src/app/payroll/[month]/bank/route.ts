import { monthName } from '@/lib/fees'
import { staffNo } from '@/lib/payroll'
import { xlsxResponse } from '@/lib/xlsx-response'
import { readMonth } from '../files'

/** Who still gets how much, for the bank. Those without an account are on a sheet of their own. */
export async function GET(_: Request, { params }: { params: Promise<{ month: string }> }) {
  const asked = await readMonth(params, true)
  if (asked.refused) return asked.refused
  const due = asked.slips.filter(({ payment_id, net }) => !payment_id && net > 0), banked = due.filter(({ person }) => person.account), others = due.filter(({ person }) => !person.account)
  return xlsxResponse(`Salaries for the bank ${asked.month}`, [{
    name: 'For the bank',
    columns: [{ name: 'Name', width: 30 }, { name: 'Account number', width: 22 }, { name: 'IFSC', width: 14 }, { name: 'Bank', width: 22 }, { name: 'Amount (₹)', kind: 'money', total: true }, { name: 'For', width: 26 }],
    rows: banked.map(({ person, net }) => [person.name, person.account, person.ifsc, person.bank, net, `Salary ${monthName(asked.month)}`]),
  }, ...(others.length ? [{
    name: 'Without an account',
    columns: [{ name: 'No.', width: 9 }, { name: 'Name', width: 30 }, { name: 'Amount (₹)', kind: 'money' as const, total: true }],
    rows: others.map(({ person, net }) => [staffNo(person.no), person.name, net]),
  }] : [])])
}
