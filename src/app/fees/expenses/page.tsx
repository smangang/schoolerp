import type { Metadata } from 'next'
import Link from 'next/link'
import { ExcelLink } from '@/components/excel-link'
import { Pager } from '@/components/pager'
import { PrintButton } from '@/components/print-button'
import { Totals } from '@/components/totals'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatDate, today } from '@/lib/dates'
import { readDays } from '@/lib/day-range'
import { expenseNo, PAID_BY_LABEL } from '@/lib/expenses'
import { money, sum } from '@/lib/fees'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { getExpenses, type ListedExpense as Row } from './data'

export const metadata: Metadata = { title: 'Expenses' }
const PAGE = 50
/** Left out on phones, where the amount has to fit. The day and the kind stand under the name there. */
const WIDE = 'hidden px-3 py-2 sm:table-cell print:table-cell'

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams
  const now = today()
  const { from, to, problem } = readDays((key) => params[key], `${now.slice(0, 7)}-01`)
  const kind = typeof params.kind === 'string' ? params.kind : ''
  const all: Row[] = problem ? [] : await getExpenses(from, to)
  const kinds = [...new Set(all.map(({ category }) => category))].sort((a, b) => a.localeCompare(b))
  // Kept in the list when the new days have none of it, so that the filter is never on unseen.
  if (kind && !kinds.includes(kind)) kinds.push(kind)
  const rows = kind ? all.filter(({ category }) => category === kind) : all
  const valid = rows.filter(({ removed }) => !removed)
  const groups = (of: (row: Row) => string) => [...new Set(valid.map(of))]
    .map((name) => ({ name, total: sum(valid.filter((row) => of(row) === name).map(({ amount }) => amount)) })).sort((a, b) => b.total - a.total)
  const { rows: here, page } = slicePage(rows, readPage(params), PAGE), shown = new Set(here)
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <Link href="/fees" className="text-primary underline underline-offset-4 print:hidden">Fees</Link>
      <div className="mt-3 mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Expenses</h1>
        <div className="flex flex-wrap gap-3 print:hidden">
          {rows.length > 0 && <><ExcelLink href="/fees/expenses/excel" filters={{ from, to, kind }} /><PrintButton /></>}
          <Link href="/fees/expenses/months" className={buttonVariants({ variant: 'outline' })}>Fees against expenses</Link>
          <Link href="/fees/expenses/new" className={buttonVariants()}>Add an expense</Link>
        </div>
      </div>
      <form className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <label htmlFor="from">From</label><Input id="from" name="from" type="date" defaultValue={from} max={now} className="w-44" required />
        <label htmlFor="to">to</label><Input id="to" name="to" type="date" defaultValue={to} max={now} className="w-44" required />
        <Select key={kind} name="kind" aria-label="What it was for" defaultValue={kind} className="w-56"><option value="">Everything</option>{kinds.map((name) => <option key={name}>{name}</option>)}</Select>
        <Button variant="outline">Show</Button>
      </form>
      {problem ? <p role="alert" className="font-semibold text-wait">{problem}</p> : (
        <>
          <p className="mb-5 text-xl"><strong>{money(sum(valid.map(({ amount }) => amount)))}</strong> spent{kind && ` on ${kind}`} {from === to ? `on ${formatDate(from)}` : `from ${formatDate(from)} to ${formatDate(to)}`}</p>
          {!rows.length ? <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No expenses entered for these days.</p> : (
            <>
              <div className="mb-8 grid gap-6 sm:grid-cols-2 print:grid-cols-2">
                <Totals title="What it was for" rows={groups(({ category }) => category)} />
                <Totals title="How it was paid" rows={groups(({ paid_by }) => PAID_BY_LABEL[paid_by])} />
              </div>
              <div className="overflow-x-auto rounded-lg border bg-card print:overflow-visible print:rounded-none">
                <table className="w-full text-left text-base print:text-[9pt]">
                  <thead><tr className="border-b">{['Expense', 'Paid on', 'Paid to', 'For', 'Paid by', 'Bill'].map((name) => <th key={name} scope="col" className={['Expense', 'Paid to'].includes(name) ? 'px-3 py-2' : WIDE}>{name}</th>)}<th scope="col" className="px-3 py-2 text-right">Amount</th></tr></thead>
                  <tbody>
                    {/* Paper gets every row, the screen one page. */}
                    {rows.map((row) => (
                      <tr key={row.expense_no} className={`border-b align-top last:border-b-0 ${shown.has(row) ? '' : 'hidden print:table-row'}`}>
                        <td className="px-3 py-2"><Link href={`/fees/expenses/${row.expense_no}`} className="text-primary underline underline-offset-4 print:no-underline">{expenseNo(row.expense_no)}</Link></td>
                        <td className={`${WIDE} whitespace-nowrap`}>{formatDate(row.spent_on)}</td>
                        <td className="px-3 py-2 break-words">{row.paid_to}<span className="block text-muted-foreground sm:hidden print:hidden">{row.category}, {formatDate(row.spent_on)}</span>{row.note && <span className="block text-muted-foreground">{row.note}</span>}</td>
                        <td className={WIDE}>{row.category}</td>
                        <td className={WIDE}>{PAID_BY_LABEL[row.paid_by]}{row.reference && <span className="block text-muted-foreground">{row.reference}</span>}</td>
                        <td className={WIDE}>{row.bills ? 'Yes' : <span className="text-wait">No</span>}</td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">{row.removed ? <><s>{money(row.amount)}</s><span className="block text-destructive">removed</span></> : money(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={page} size={PAGE} total={rows.length} href={(next) => address('/fees/expenses', { from, to, kind, page: next })} />
            </>
          )}
        </>
      )}
    </main>
  )
}
