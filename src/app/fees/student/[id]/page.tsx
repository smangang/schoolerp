import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { isUuid } from '@/lib/admission-form'
import { formatDate, today } from '@/lib/dates'
import { billName, MODE_LABEL, money, receiptNo, type Bill, type PaymentMode } from '@/lib/fees'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getAccount, getFees, getYear } from '../../data'
import { AddCharge, ChangeBill, OwnFee } from './account-forms'
import { CollectForm } from './collect-form'

export const metadata: Metadata = { title: 'Fee account' }

const PAGE = 12

interface ReceiptRow { receipt_no: number; total: number; payment_mode: PaymentMode; paid_at: string; cancelled_at: string | null }

export default async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!isUuid(id)) notFound()
  const [account, session, year, supabase] = await Promise.all([getAccount(id), getSession(), getYear(), createClient()])
  if (!account) notFound()
  const admin = session?.role === 'super_admin'
  const [bills, receipts, fees, own] = await Promise.all([
    supabase.from('fee_invoices').select('id, title, frequency, month_year, amount_due, discount, amount_paid, balance, due_date, note')
      .eq('student_id', id).order('due_date', { ascending: false }).order('title').returns<Bill[]>(),
    supabase.from('receipts').select('receipt_no, total, payment_mode, paid_at, cancelled_at').eq('student_id', id).order('receipt_no', { ascending: false }).returns<ReceiptRow[]>(),
    year ? getFees(year.id, account.class_id) : [],
    supabase.from('student_fees').select('fee_structure_id, amount, note').eq('student_id', id).returns<{ fee_structure_id: string; amount: number; note: string | null }[]>(),
  ])
  const error = bills.error ?? receipts.error ?? own.error
  if (error) throw new Error(`Reading a fee account failed: ${error.message}`)
  // Oldest first, so an old due is paid before a new one.
  const open = bills.data!.filter(({ balance }) => balance > 0).sort((a, b) => a.due_date.localeCompare(b.due_date) || a.title.localeCompare(b.title))
  const settled = bills.data!.filter(({ balance }) => balance === 0)
  const special = fees.map((fee) => ({ fee, own: own.data!.find(({ fee_structure_id }) => fee_structure_id === fee.id) ?? null }))

  const taken = slicePage(receipts.data!, readPage(query, 'receipts'), PAGE), paid = slicePage(settled, readPage(query, 'paid'), PAGE)
  // Turning one list leaves the other where it is.
  const href = (to: { receipts?: number; paid?: number }) => address(`/fees/student/${id}`, Object.fromEntries(Object.entries({ receipts: taken.page, paid: paid.page, ...to }).filter(([, page]) => page > 1)))

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/fees" className="text-primary underline underline-offset-4">Fees</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold break-words">{account.full_name}</h1>
          <p className="text-muted-foreground">{account.class_name}, <Link href={`/admin/students/${id}`} className="underline underline-offset-4">{account.admission_no}</Link>{account.guardian_name && `, child of ${account.guardian_name}`}{account.guardian_phone && `, ${account.guardian_phone}`}{account.status !== 'Active' && ', no longer studying here'}</p>
        </div>
        {account.status === 'Active' && <Link href={`/fees/bills?student=${id}`} className={buttonVariants({ variant: 'outline' })}>Make bills for a month</Link>}
      </div>
      <div className="grid items-start gap-x-12 gap-y-10 md:grid-cols-[1.35fr_1fr]">
        <div className="space-y-10">
          {open.length ? <CollectForm key={open.map(({ id, balance }) => id + balance).join()} student={id} bills={open} today={today()} /> : (
            <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nothing owed.</p>
          )}
          <section aria-labelledby="receipts">
            <h2 id="receipts" className="mb-2 text-xl font-bold">Receipts</h2>
            {receipts.data!.length ? (
              <ul className="divide-y rounded-lg border bg-card">
                {taken.rows.map((row) => (
                  <li key={row.receipt_no}>
                    <Link href={`/fees/receipts/${row.receipt_no}`} className="flex justify-between gap-4 px-4 py-2.5 hover:bg-muted">
                      <span><span className="font-semibold">{receiptNo(row.receipt_no)}</span>, {formatDate(row.paid_at)}, {MODE_LABEL[row.payment_mode]}</span>
                      <span>{row.cancelled_at ? <><s>{money(row.total)}</s> <span className="text-destructive">cancelled</span></> : money(row.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted-foreground">No payments yet.</p>}
            <Pager label="Pages of receipts" page={taken.page} size={PAGE} total={receipts.data!.length} href={(to) => `${href({ receipts: to })}#receipts`} />
          </section>
          {settled.length > 0 && (
            <section aria-labelledby="settled">
              <h2 id="settled" className="mb-2 text-xl font-bold">Paid bills</h2>
              <ul className="divide-y rounded-lg border bg-card">
                {paid.rows.map((bill) => (
                  <li key={bill.id} className="flex justify-between gap-4 px-4 py-2.5">
                    <span className="min-w-0 break-words">{billName(bill)}{bill.discount > 0 && <span className="block text-muted-foreground">{money(bill.discount)} discount, {bill.note}</span>}</span>
                    <span>{money(bill.amount_paid)}</span>
                  </li>
                ))}
              </ul>
              <Pager label="Pages of paid bills" page={paid.page} size={PAGE} total={settled.length} href={(to) => `${href({ paid: to })}#settled`} />
            </section>
          )}
        </div>
        <aside className="space-y-8">
          <AddCharge student={id} today={today()} />
          {admin && open.length > 0 && <ChangeBill bills={open} />}
          {special.length > 0 && (
            <section aria-labelledby="own">
              <h2 id="own" className="text-xl font-bold">What this student pays</h2>
              <p className="mb-2 text-muted-foreground">{admin ? 'Change an amount for a concession, or to add a fee such as the bus. Used for new bills.' : 'Only the super admin can change these.'}</p>
              <ul className="divide-y rounded-lg border bg-card">
                {special.map(({ fee, own }) => <OwnFee key={`${fee.id} ${own?.amount}`} student={id} fee={fee} own={own} editable={admin} />)}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  )
}
