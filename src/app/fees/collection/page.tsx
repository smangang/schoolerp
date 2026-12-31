import type { Metadata } from 'next'
import Link from 'next/link'
import { PrintButton } from '@/components/print-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDate, formatDateTime, isDate, today } from '@/lib/dates'
import { MODE_LABEL, money, receiptNo, sum, type PaymentMode } from '@/lib/fees'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Collection' }
const MAX_DAYS = 366

interface Taken { receipt_no: number; student: string; class_name: string; total: number; mode: PaymentMode; reference: string | null; collected_by: string | null; paid_at: string; cancelled: boolean }
interface Collection { receipts: Taken[]; fees: { title: string; total: number }[] }

export default async function CollectionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const now = today()
  const day = (key: string, otherwise: string) => (typeof params[key] === 'string' && isDate(params[key] as string) ? (params[key] as string) : otherwise)
  const from = day('from', now)
  const to = day('to', from > now ? from : now)
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
  const problem = days < 1 ? 'The first day is after the last one.' : days > MAX_DAYS ? 'Choose at most one year.' : null
  let taken: Collection = { receipts: [], fees: [] }
  if (!problem) {
    const { data, error } = await (await createClient()).rpc('fee_collection', { from_day: from, to_day: to })
    if (error) throw new Error(`Reading the collection failed: ${error.message}`)
    taken = data
  }
  const valid = taken.receipts.filter(({ cancelled }) => !cancelled)
  const groups = (of: (row: Taken) => string) => [...new Set(valid.map(of))].map((name) => ({ name, total: sum(valid.filter((row) => of(row) === name).map(({ total }) => total)) }))
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <Link href="/fees" className="text-primary underline underline-offset-4 print:hidden">Fees</Link>
      <div className="mt-3 mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Collection {from === to ? `on ${formatDate(from)}` : `from ${formatDate(from)} to ${formatDate(to)}`}</h1>
        {valid.length > 0 && <div className="print:hidden"><PrintButton /></div>}
      </div>
      <form className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <label htmlFor="from">From</label><Input id="from" name="from" type="date" defaultValue={from} max={now} className="w-44" required />
        <label htmlFor="to">to</label><Input id="to" name="to" type="date" defaultValue={to} max={now} className="w-44" required />
        <Button variant="outline">Show</Button>
      </form>
      {problem ? <p role="alert" className="font-semibold text-wait">{problem}</p> : !taken.receipts.length ? <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No payments taken.</p> : (
        <>
          <p className="mb-5 text-xl"><strong>{money(sum(valid.map(({ total }) => total)))}</strong> in {valid.length === 1 ? '1 receipt' : `${valid.length} receipts`}</p>
          <div className="mb-8 grid gap-6 sm:grid-cols-3 print:grid-cols-3">
            <Totals title="How it was paid" rows={groups(({ mode }) => MODE_LABEL[mode])} />
            <Totals title="Who took it" rows={groups(({ collected_by }) => collected_by ?? 'The portal')} />
            <Totals title="What it was for" rows={taken.fees.map(({ title, total }) => ({ name: title, total }))} />
          </div>
          <div className="overflow-x-auto rounded-lg border bg-card print:overflow-visible print:rounded-none">
            <table className="w-full text-left text-base print:text-[9pt]">
              <thead><tr className="border-b">{['Receipt', 'When', 'Student', 'Paid by', 'Taken by'].map((name) => <th key={name} scope="col" className="px-3 py-2">{name}</th>)}<th scope="col" className="px-3 py-2 text-right">Amount</th></tr></thead>
              <tbody>
                {taken.receipts.map((row) => (
                  <tr key={row.receipt_no} className="border-b align-top last:border-b-0">
                    <td className="px-3 py-2"><Link href={`/fees/receipts/${row.receipt_no}`} className="text-primary underline underline-offset-4 print:no-underline">{receiptNo(row.receipt_no)}</Link></td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(row.paid_at)}</td>
                    <td className="px-3 py-2">{row.student}, {row.class_name}</td>
                    <td className="px-3 py-2">{MODE_LABEL[row.mode]}{row.reference && <span className="block text-muted-foreground">{row.reference}</span>}</td>
                    <td className="px-3 py-2">{row.collected_by}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{row.cancelled ? <><s>{money(row.total)}</s><span className="block text-destructive">cancelled</span></> : money(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  )
}

function Totals({ title, rows }: { title: string; rows: { name: string; total: number }[] }) {
  return (
    <section>
      <h2 className="mb-1 font-bold">{title}</h2>
      <dl>{rows.map(({ name, total }) => <div key={name} className="flex justify-between gap-4 border-t py-1.5"><dt className="min-w-0 break-words">{name}</dt><dd>{money(total)}</dd></div>)}</dl>
    </section>
  )
}
