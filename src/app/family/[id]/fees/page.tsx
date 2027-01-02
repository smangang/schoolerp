import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Pager } from '@/components/pager'
import { formatDate, today } from '@/lib/dates'
import { MODE_LABEL, money, receiptNo, sum, type PaymentMode } from '@/lib/fees'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getChild, getUnpaid } from '../../data'
import { PayForm } from './pay-form'

export const metadata: Metadata = { title: 'Fees' }

const PAGE = 12

interface Row { receipt_no: number; total: number; payment_mode: PaymentMode; paid_at: string; cancelled_at: string | null }
/** Money paid online that the school gives back. */
interface Extra { id: string; paid_at: string; refunded: number; to_refund: number }

export default async function ChildFees({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const child = await getChild((await params).id)
  // Fees are between the school and the parents.
  if ((await getSession())?.role !== 'parent') redirect(`/family/${child.id}`)
  const supabase = await createClient()
  const [bills, { data: receipts, error }, online, extra] = await Promise.all([
    getUnpaid(child.id),
    supabase.from('receipts').select('receipt_no, total, payment_mode, paid_at, cancelled_at').eq('student_id', child.id).order('receipt_no', { ascending: false }).returns<Row[]>(),
    supabase.rpc('online_payment_open'),
    supabase.from('online_payment_list').select('id, paid_at, refunded, to_refund').eq('student_id', child.id).or('to_refund.gt.0,refunded.gt.0').order('paid_at', { ascending: false }).returns<Extra[]>(),
  ])
  if (error) throw new Error(`Reading a child's receipts failed: ${error.message}`)
  if (online.error || extra.error) throw new Error(`Reading a child's online payments failed: ${(online.error ?? extra.error)?.message}`)
  const { rows, page } = slicePage(receipts, readPage(await searchParams), PAGE)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Fees</h1>
      <p className="mt-2 text-lg">{bills.length ? <>To pay: <strong>{money(sum(bills.map(({ balance }) => balance)))}</strong></> : 'Nothing to pay.'}</p>
      {bills.length > 0 && <p className="text-muted-foreground">{online.data ? 'Pay here by UPI, card or net banking, or at the school office.' : 'Pay at the school office. Your receipt then appears here.'}</p>}
      <PayForm student={child.id} bills={bills} online={online.data === true} today={today()} />
      <h2 id="receipts" className="mt-10 mb-3 text-xl font-bold">Receipts</h2>
      {receipts.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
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
      <Pager page={page} size={PAGE} total={receipts.length} href={(to) => `${address(`/family/${child.id}/fees`, { page: to })}#receipts`} />
      {extra.data?.map((row) => (
        <p key={row.id} className="mt-4 border-l-4 border-wait bg-card px-4 py-3">
          From your online payment on {formatDate(row.paid_at)}, {row.to_refund > 0 ? <>the school will give back {money(row.to_refund)}.</> : <>{money(row.refunded)} was given back. It takes 5 to 7 working days to reach your account.</>}
        </p>
      ))}
    </main>
  )
}
