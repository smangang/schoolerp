import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { formatDate, today } from '@/lib/dates'
import { billName, MODE_LABEL, money, receiptNo, sum, type PaymentMode } from '@/lib/fees'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getChild, getUnpaid } from '../../data'

export const metadata: Metadata = { title: 'Fees' }

interface Row { receipt_no: number; total: number; payment_mode: PaymentMode; paid_at: string; cancelled_at: string | null }

export default async function ChildFees({ params }: { params: Promise<{ id: string }> }) {
  const child = await getChild((await params).id)
  // Fees are between the school and the parents.
  if ((await getSession())?.role !== 'parent') redirect(`/family/${child.id}`)
  const [bills, { data: receipts, error }] = await Promise.all([
    getUnpaid(child.id),
    (await createClient()).from('receipts').select('receipt_no, total, payment_mode, paid_at, cancelled_at').eq('student_id', child.id).order('receipt_no', { ascending: false }).returns<Row[]>(),
  ])
  if (error) throw new Error(`Reading a child's receipts failed: ${error.message}`)
  const now = today()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Fees</h1>
      <p className="mt-2 text-lg">{bills.length ? <>To pay: <strong>{money(sum(bills.map(({ balance }) => balance)))}</strong></> : 'Nothing to pay.'}</p>
      {bills.length > 0 && (
        <>
          <p className="text-muted-foreground">Pay at the school office. Your receipt then appears here.</p>
          <ul className="mt-4 divide-y rounded-lg border bg-card">
            {bills.map((bill) => (
              <li key={bill.id} className="flex items-baseline justify-between gap-6 px-4 py-3">
                <span className="min-w-0 break-words">
                  <span className="font-semibold">{billName(bill)}</span>
                  <span className={bill.due_date < now ? 'block font-semibold text-destructive' : 'block text-muted-foreground'}>{bill.due_date < now ? 'Was due' : 'Due'} {formatDate(bill.due_date)}</span>
                  {bill.amount_paid > 0 && <span className="block text-muted-foreground">{money(bill.amount_paid)} already paid</span>}
                </span>
                <span className="text-lg font-bold tabular-nums">{money(bill.balance)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 className="mt-10 mb-3 text-xl font-bold">Receipts</h2>
      {receipts.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {receipts.map((row) => (
            <li key={row.receipt_no} className="flex items-baseline justify-between gap-6 px-4 py-3">
              <span>
                <a href={`/family/${child.id}/receipts/${row.receipt_no}`} target="_blank" className="font-semibold text-primary underline underline-offset-4">Receipt {receiptNo(row.receipt_no)}</a>
                <span className="block text-muted-foreground">{formatDate(row.paid_at)}, {MODE_LABEL[row.payment_mode]}</span>
              </span>
              {row.cancelled_at ? <span className="text-destructive">Cancelled</span> : <span className="text-lg tabular-nums">{money(row.total)}</span>}
            </li>
          ))}
        </ul>
      ) : <p className="text-muted-foreground">No payments yet.</p>}
    </main>
  )
}
