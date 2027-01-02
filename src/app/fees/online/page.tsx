import type { Metadata } from 'next'
import Link from 'next/link'
import { ListFilter } from '@/components/list-filter'
import { Pager } from '@/components/pager'
import { formatDateTime } from '@/lib/dates'
import { money, receiptNo } from '@/lib/fees'
import { getGatewayState } from '@/lib/gateway'
import { getRazorpayKeys } from '@/lib/online-payments'
import { address, readPage, searchOf, span, type Query } from '@/lib/paging'
import { isTestKey } from '@/lib/razorpay'
import { searchFilter } from '@/lib/search'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { GiveBack, KeysForm, OnlineSwitch, TestPayment, WebhookSecret } from './online-forms'

export const metadata: Metadata = { title: 'Online payments' }
const PAGE = 50

interface Row { id: string; student_id: string; full_name: string; admission_no: string; amount: number; payment_id: string; paid_at: string; refunded: number; receipt_no: number | null; receipt_cancelled: boolean; to_refund: number }

export default async function OnlinePaymentsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams, page = readPage(query), search = searchOf(query)
  const supabase = await createClient()
  const admin = (await getSession())?.role === 'super_admin'
  const list = () => supabase.from('online_payment_list').select('id, student_id, full_name, admission_no, amount, payment_id, paid_at, refunded, receipt_no, receipt_cancelled, to_refund', { count: 'exact' }).order('paid_at', { ascending: false }).order('id')
  const words = searchFilter(['full_name', 'admission_no', 'payment_id'], search)
  const [recent, owed] = await Promise.all([(words ? list().or(words) : list()).range(...span(page, PAGE)).returns<Row[]>(), list().gt('to_refund', 0).returns<Row[]>()])
  // PGRST103: a page after the last one.
  const error = owed.error ?? (recent.error?.code === 'PGRST103' ? null : recent.error)
  if (error) throw new Error(`Reading the online payments failed: ${error.message}`)
  const rows = recent.data ?? [], total = recent.count ?? 0

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/fees" className="text-primary underline underline-offset-4">Fees</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Online payments</h1>
      <div className={admin ? 'grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_22rem]' : undefined}>
        <div className="space-y-10">
          {owed.data!.length > 0 && (
            <section aria-labelledby="owed">
              <h2 id="owed" className="mb-1 text-xl font-bold">To give back</h2>
              <p className="mb-3 text-muted-foreground">The bills were already paid when this money arrived, or the receipt was cancelled.{!admin && ' Only the super admin can give it back.'}</p>
              <ul className="divide-y rounded-lg border bg-card">
                {owed.data!.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-3">
                    <Payment row={row} />
                    {admin ? <GiveBack id={row.id} amount={row.to_refund} name={row.full_name} /> : <strong>{money(row.to_refund)}</strong>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="recent">
            <h2 id="recent" className="mb-3 text-xl font-bold">Payments</h2>
            {(search || total > PAGE) && <ListFilter path="/fees/online" search={{ value: search, label: 'name, admission number or payment ID' }} />}
            {rows.length ? (
              <>
                <ul className="divide-y rounded-lg border bg-card">
                  {rows.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3">
                      <Payment row={row} />
                      <span className="text-right">
                        <span className="block text-lg font-bold tabular-nums">{money(row.amount)}</span>
                        {row.refunded > 0 && <span className="text-wait">{money(row.refunded)} given back</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{search || page > 1 ? 'No payment matches.' : 'Payments that parents make online are listed here, each with its receipt.'}</p>}
            <Pager page={page} size={PAGE} total={total} href={(to) => address('/fees/online', { q: search, page: to })} />
          </section>
        </div>
        {admin && <Settings />}
      </div>
    </main>
  )
}

function Payment({ row }: { row: Row }) {
  return (
    <div className="min-w-0 break-words">
      <Link href={`/fees/student/${row.student_id}`} className="font-semibold text-primary underline underline-offset-4">{row.full_name}</Link> <span className="text-muted-foreground">{row.admission_no}</span>
      <p className="text-muted-foreground">
        {formatDateTime(row.paid_at)}, {row.receipt_no ? <><Link href={`/fees/receipts/${row.receipt_no}`} className="text-primary underline underline-offset-4">{receiptNo(row.receipt_no)}</Link>{row.receipt_cancelled && ' cancelled'}</> : 'no receipt'}
      </p>
      <p className="text-base text-muted-foreground">{row.payment_id}</p>
    </div>
  )
}

async function Settings() {
  const supabase = await createClient()
  const [{ data, error }, keys, gateway] = await Promise.all([
    supabase.from('system_settings').select('online_payments_enabled, razorpay_key_id, has_razorpay_webhook').single<{ online_payments_enabled: boolean; razorpay_key_id: string | null; has_razorpay_webhook: boolean }>(),
    getRazorpayKeys(),
    getGatewayState(),
  ])
  if (error) throw new Error(`Reading the online payment settings failed: ${error.message}`)
  const testing = Boolean(keys && isTestKey(keys.keyId))
  const link = 'text-primary underline underline-offset-4'
  return (
    <aside className="space-y-10">
      <section className="space-y-3">
        <OnlineSwitch enabled={data.online_payments_enabled} ready={Boolean(keys) && !testing} />
        {data.online_payments_enabled && !gateway?.online_access_enabled && <p className="font-semibold text-wait">Parents do not see the button while internet access is off. <Link href="/admin/settings/internet" className={link}>Internet gateway</Link></p>}
        {data.razorpay_key_id && !keys && <p className="font-semibold text-destructive">The saved keys cannot be opened on this PC. Enter them again.</p>}
      </section>
      <section aria-labelledby="keys">
        <h2 id="keys" className="mb-2 text-xl font-bold">Razorpay keys</h2>
        <p className="mb-4">In the Razorpay dashboard, open Account &amp; Settings, then API Keys. Start with test keys, which move no money.</p>
        <KeysForm keyId={data.razorpay_key_id} />
        {testing && <div className="mt-6"><p className="mb-3">Test keys are saved, so parents cannot pay yet.</p><TestPayment /></div>}
      </section>
      <section aria-labelledby="notices">
        <h2 id="notices" className="mb-2 text-xl font-bold">Notifications from Razorpay</h2>
        {gateway?.tunnel_mode === 'NAMED_TUNNEL' && gateway.custom_domain ? (
          <>
            <p className="mb-3">Optional. The portal already asks Razorpay about unfinished payments every minute. With this, receipts are made at once. In the Razorpay dashboard, add a webhook with this address and secret, and tick the event order.paid.</p>
            <WebhookSecret address={`https://${gateway.custom_domain}/api/razorpay`} saved={data.has_razorpay_webhook} />
          </>
        ) : <p>Nothing to set up. The portal asks Razorpay about unfinished payments every minute.</p>}
      </section>
    </aside>
  )
}
