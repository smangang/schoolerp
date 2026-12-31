import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDateTime } from '@/lib/dates'
import { billName, MODE_LABEL, money, receiptNo } from '@/lib/fees'
import { getSession } from '@/lib/session'
import { getReceipt } from '../../data'
import { CancelReceipt } from './cancel-receipt'

export const metadata: Metadata = { title: 'Receipt' }

export default async function ReceiptPage({ params }: { params: Promise<{ no: string }> }) {
  const [receipt, session] = await Promise.all([getReceipt((await params).no), getSession()])
  if (!receipt) notFound()
  const student = receipt.students
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/fees/student/${student.id}`} className="text-primary underline underline-offset-4">{student.full_name}</Link>
      <h1 className="mt-3 mb-1 text-3xl font-bold">Receipt {receiptNo(receipt.receipt_no)}</h1>
      <p className="mb-6 text-muted-foreground">{formatDateTime(receipt.paid_at)}, taken by {receipt.collector?.full_name ?? 'the portal'}</p>
      {receipt.cancelled_at && <p className="mb-6 max-w-xl border-l-4 border-closed bg-card px-4 py-3"><strong className="text-destructive">Cancelled</strong> on {formatDateTime(receipt.cancelled_at)}: {receipt.cancel_reason}</p>}
      <div className="max-w-xl rounded-lg border bg-card">
        <p className="border-b px-4 py-3">{student.full_name}, {receipt.class_name}, {student.admission_no}</p>
        <ul className="divide-y">
          {receipt.transactions.map(({ amount_paid, fee_invoices }, i) => (
            <li key={i} className="flex justify-between gap-4 px-4 py-2.5"><span className="min-w-0 break-words">{billName(fee_invoices)}</span><span>{money(amount_paid)}</span></li>
          ))}
        </ul>
        <p className="flex justify-between gap-4 border-t px-4 py-3 text-xl font-bold"><span>{MODE_LABEL[receipt.payment_mode]}{receipt.reference && <span className="text-base font-normal text-muted-foreground"> {receipt.reference}</span>}</span><span>{money(receipt.total)}</span></p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href={`/fees/receipts/${receipt.receipt_no}/pdf`} target="_blank" className={buttonVariants()}>Print receipt</a>
        <Link href="/fees" className={buttonVariants({ variant: 'outline' })}>Next student</Link>
      </div>
      {session?.role === 'super_admin' && !receipt.cancelled_at && <CancelReceipt no={receipt.receipt_no} online={receipt.payment_mode === 'Razorpay'} />}
    </main>
  )
}
