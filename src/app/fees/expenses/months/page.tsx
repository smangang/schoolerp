import type { Metadata } from 'next'
import Link from 'next/link'
import { PrintButton } from '@/components/print-button'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { today } from '@/lib/dates'
import { balance, monthEnd, monthsBack } from '@/lib/expenses'
import { money, monthName, sum } from '@/lib/fees'
import { createClient } from '@/lib/supabase/server'
import type { SchoolYear } from '../../data'

export const metadata: Metadata = { title: 'Fees against expenses' }

interface Month { month: string; fees: number; spent: number }

export default async function MonthsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const chosen = (await searchParams).year
  const now = today()
  const supabase = await createClient()
  // A year that has not begun has nothing to show.
  const { data: years, error: yearsError } = await supabase.from('academic_years').select('id, name, start_date, end_date').lte('start_date', now).order('start_date', { ascending: false }).returns<SchoolYear[]>()
  if (yearsError) throw new Error(`Reading the school years failed: ${yearsError.message}`)
  const year = years.find(({ id }) => id === chosen)
  const from = year?.start_date ?? monthsBack(12, now)
  const to = year && year.end_date < now ? year.end_date : now
  const { data, error } = await supabase.rpc('money_by_month', { from_day: from, to_day: to })
  if (error) throw new Error(`Reading the months failed: ${error.message}`)
  const months = data as Month[]
  const fees = sum(months.map((row) => row.fees)), spent = sum(months.map((row) => row.spent))
  const left = (row: { fees: number; spent: number }) => {
    const amount = sum([row.fees, -row.spent])
    return <td className={`px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 text-right whitespace-nowrap ${amount < 0 ? 'text-destructive' : ''}`}>{balance(amount)}</td>
  }
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <Link href="/fees/expenses" className="text-primary underline underline-offset-4 print:hidden">Expenses</Link>
      <div className="mt-3 mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Fees against expenses</h1>
        <div className="print:hidden"><PrintButton /></div>
      </div>
      <form className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <Select name="year" aria-label="Months to show" defaultValue={year?.id ?? ''} className="w-64">
          <option value="">Last 12 months</option>
          {years.map(({ id, name }) => <option key={id} value={id}>School year {name}</option>)}
        </Select>
        <Button variant="outline">Show</Button>
      </form>
      <div className="overflow-x-auto rounded-lg border bg-card print:overflow-visible print:rounded-none">
        <table className="w-full text-left text-sm tabular-nums sm:text-base">
          <caption className="sr-only">Fees taken and money spent in each month</caption>
          <thead><tr className="border-b"><th scope="col" className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3">Month</th>{['Fees taken', 'Spent', 'Left over'].map((name) => <th key={name} scope="col" className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 text-right">{name}</th>)}</tr></thead>
          <tbody>
            {months.map((row) => {
              const days = new URLSearchParams({ from: `${row.month}-01`, to: monthEnd(row.month) < now ? monthEnd(row.month) : now }).toString()
              return (
                <tr key={row.month} className="border-b">
                  <th scope="row" className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 font-normal whitespace-nowrap"><span className="sm:hidden print:hidden">{monthName(row.month).replace(/^(...)\S*/, '$1')}</span><span className="max-sm:hidden print:inline">{monthName(row.month)}</span></th>
                  <td className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 text-right whitespace-nowrap">{row.fees ? <Link href={`/fees/collection?${days}`} className="text-primary underline underline-offset-4 print:no-underline">{money(row.fees)}</Link> : money(0)}</td>
                  <td className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 text-right whitespace-nowrap">{row.spent ? <Link href={`/fees/expenses?${days}`} className="text-primary underline underline-offset-4 print:no-underline">{money(row.spent)}</Link> : money(0)}</td>
                  {left(row)}
                </tr>
              )
            })}
          </tbody>
          <tfoot><tr className="font-bold"><th scope="row" className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3">Total</th><td className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 text-right whitespace-nowrap">{money(fees)}</td><td className="px-1.5 py-2 first:pl-3 last:pr-3 sm:px-3 text-right whitespace-nowrap">{money(spent)}</td>{left({ fees, spent })}</tr></tfoot>
        </table>
      </div>
      <p className="mt-4 text-muted-foreground">Counts the receipts and expenses in the portal, without cancelled and removed ones. Money that came in some other way, such as a donation, is not included.</p>
    </main>
  )
}
