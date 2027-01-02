import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ListFilter } from '@/components/list-filter'
import { Pager } from '@/components/pager'
import { formatDate, formatDateTime } from '@/lib/dates'
import { getGatewayState } from '@/lib/gateway'
import { address, one, readPage, searchOf, span, type Query } from '@/lib/paging'
import { searchFilter } from '@/lib/search'
import { getSchoolName, getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { describeMessage, fillTemplate, TEMPLATES, type MessageKind, type MessageState } from '@/lib/whatsapp'
import { getWhatsAppKeys, verifyToken } from '@/lib/whatsapp-sender'
import { AccessForm, ReportSettings, TemplateCheck, TestMessage, WhatsAppSwitch } from './whatsapp-forms'

export const metadata: Metadata = { title: 'WhatsApp messages' }
const PAGE = 50
const STATES = { failed: ['Failed', 'Not sent'], waiting: ['Queued', 'Waiting'], sent: ['Sent', 'Sent'] } as const
const KIND: Record<MessageKind, string> = { absence: 'Absent', fees: 'Fee reminder', notice: 'Notice' }
const link = 'text-primary underline underline-offset-4'

interface Row extends MessageState { id: string; kind: MessageKind; recipient: string; day: string; sent_at: string | null; students: { id: string; full_name: string; classes: { name: string }; sections: { section_name: string } | null } }

export default async function MessagesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const role = (await getSession())?.role
  if (role !== 'super_admin' && role !== 'accountant') redirect('/attendance')
  const query = await searchParams, page = readPage(query), search = searchOf(query)
  const kind = (['absence', 'fees'] as const).find((known) => known === one(query, 'kind')) ?? ''
  const state = (['failed', 'waiting', 'sent'] as const).find((known) => known === one(query, 'state')) ?? ''
  let list = (await createClient()).from('outbound_queue')
    .select('id, kind, recipient, day, status, delivery, error, sent_at, students!inner(id, full_name, classes(name), sections(section_name))', { count: 'exact' })
  if (kind) list = list.eq('kind', kind)
  if (state) list = list.eq('status', STATES[state][0])
  const words = searchFilter(['full_name', 'admission_no'], search)
  if (words) list = list.or(words, { referencedTable: 'students' })
  const { data, error, count } = await list.order('day', { ascending: false }).order('created_at', { ascending: false }).order('id').range(...span(page, PAGE)).returns<Row[]>()
  // PGRST103: a page after the last one.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading the messages failed: ${error.message}`)
  const rows = data ?? [], filters = { q: search, kind, state }, filtered = Boolean(search || kind || state)
  const days = [...new Set(rows.map(({ day }) => day))]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/attendance" className={link}>Attendance</Link>
      <h1 className="mt-3 text-3xl font-bold">WhatsApp messages</h1>
      <p className="mb-6 text-muted-foreground">About absence and fees. Notices to a class, the staff or everyone are under <Link href="/messages" className={link}>WhatsApp lists</Link>.</p>
      <div className={role === 'super_admin' ? 'grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_22rem]' : undefined}>
        <div className="space-y-8">
          {(rows.length > 0 || filtered) && (
            <ListFilter path="/attendance/messages" search={{ value: search, label: 'name or admission number' }} choices={[
              { name: 'kind', label: 'What about', value: kind, options: [['', 'Absence and fees'], ['absence', 'Absence'], ['fees', 'Fee reminders']] },
              { name: 'state', label: 'How it went', value: state, options: [['', 'Sent or not'], ...(['failed', 'waiting', 'sent'] as const).map((value) => [value, STATES[value][1]] as const)] },
            ]} />
          )}
          {days.length ? days.map((day) => (
            <section key={day} aria-labelledby={day}>
              <h2 id={day} className="mb-3 text-xl font-bold">{formatDate(day)}</h2>
              <ul className="divide-y rounded-lg border bg-card">
                {rows.filter((row) => row.day === day).map((row) => (
                  <li key={row.id} className="px-4 py-3 break-words">
                    <Link href={`/admin/students/${row.students.id}`} className={cn(link, 'font-semibold')}>{row.students.full_name}</Link> <span className="text-muted-foreground">{row.students.classes.name} {row.students.sections?.section_name}</span>
                    <p className={row.status === 'Failed' ? 'text-destructive' : row.status === 'Queued' ? 'text-wait' : 'text-muted-foreground'}>{KIND[row.kind]}. {describeMessage(row)}</p>
                    {row.sent_at && <p className="text-base text-muted-foreground">{formatDateTime(row.sent_at)} to +{row.recipient}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{filtered ? 'No message matches.' : 'Messages to parents about absence and overdue fees are listed here.'}</p>}
          <Pager page={page} size={PAGE} total={count ?? 0} href={(to) => address('/attendance/messages', { ...filters, page: to })} />
        </div>
        {role === 'super_admin' && <Settings />}
      </div>
    </main>
  )
}

interface Saved { whatsapp_enabled: boolean; whatsapp_phone_id: string | null; whatsapp_account_id: string | null; has_whatsapp_app_secret: boolean; whatsapp_number: string | null; whatsapp_template_status: string | null; whatsapp_fee_template_status: string | null; whatsapp_notice_template_status: string | null; whatsapp_error: string | null }
const STATUS: Record<string, string> = { APPROVED: 'Approved by Meta', PENDING: 'Waiting for Meta', REJECTED: 'Not approved by Meta' }

async function Settings() {
  const [{ data, error }, keys, gateway, school] = await Promise.all([
    (await createClient()).from('system_settings').select('whatsapp_enabled, whatsapp_phone_id, whatsapp_account_id, has_whatsapp_app_secret, whatsapp_number, whatsapp_template_status, whatsapp_fee_template_status, whatsapp_notice_template_status, whatsapp_error').single<Saved>(),
    getWhatsAppKeys(), getGatewayState(), getSchoolName(),
  ])
  if (error) throw new Error(`Reading the WhatsApp settings failed: ${error.message}`)
  const wordings = [
    { kind: 'absence', title: 'Wording for absence', status: data.whatsapp_template_status },
    { kind: 'fees', title: 'Wording for fee reminders', status: data.whatsapp_fee_template_status },
    { kind: 'notice', title: 'Wording for notices', status: data.whatsapp_notice_template_status },
  ] as const
  return (
    <aside className="space-y-10">
      <section className="space-y-3">
        <WhatsAppSwitch enabled={data.whatsapp_enabled} ready={Boolean(keys) && data.whatsapp_template_status === 'APPROVED'} />
        {data.whatsapp_enabled && !gateway?.online_access_enabled && <p className="font-semibold text-wait">Nothing is sent while internet access is off. <Link href="/admin/settings/internet" className={link}>Internet gateway</Link></p>}
        {data.whatsapp_error && <p className="font-semibold text-destructive">{data.whatsapp_error}</p>}
        {data.whatsapp_phone_id && !keys && <p className="font-semibold text-destructive">The saved access token cannot be opened on this PC. Enter it again.</p>}
      </section>
      <section aria-labelledby="access">
        <h2 id="access" className="mb-2 text-xl font-bold">WhatsApp access</h2>
        {data.whatsapp_number && <p className="mb-2">Messages come from <strong>{data.whatsapp_number}</strong>.</p>}
        <p className="mb-4">In Meta’s developer dashboard, open your app, then WhatsApp, API Setup for the two IDs. Make the token for a system user in Business settings, with the permissions whatsapp_business_messaging and whatsapp_business_management.</p>
        <AccessForm phoneId={data.whatsapp_phone_id} accountId={data.whatsapp_account_id} saved={Boolean(keys)} />
      </section>
      {wordings.map(({ kind, title, status }) => (
        <section key={kind} aria-labelledby={kind}>
          <h2 id={kind} className="mb-2 text-xl font-bold">{title}</h2>
          <p className="mb-3 border-l-4 border-input bg-card px-4 py-3">{fillTemplate(kind, [school, ...TEMPLATES[kind].example])}</p>
          {status && <p className={cn('mb-3 font-semibold', status === 'APPROVED' ? 'text-open' : 'text-wait')}>{STATUS[status] ?? `Meta says: ${status.toLowerCase()}`}</p>}
          {keys ? <TemplateCheck kind={kind} status={status} /> : <p className="text-muted-foreground">Save the access first, then send this to Meta for approval.</p>}
          {keys && status === 'APPROVED' && <div className="mt-6"><TestMessage kind={kind} /></div>}
          {kind === 'fees' && status === 'APPROVED' && <p className="mt-4">Send reminders under <Link href="/fees/reminders" className={link}>Fees, Reminders</Link>.</p>}
          {kind === 'notice' && status === 'APPROVED' && <p className="mt-4">Send notices from the <Link href="/messages" className={link}>WhatsApp lists</Link>.</p>}
        </section>
      ))}
      <section aria-labelledby="reports">
        <h2 id="reports" className="mb-2 text-xl font-bold">Delivery reports</h2>
        {gateway?.tunnel_mode === 'NAMED_TUNNEL' && gateway.custom_domain ? (
          <>
            <p className="mb-4">Optional. Shows which messages were delivered and read. In Meta’s developer dashboard, open WhatsApp, Configuration, enter the URL and token below, and subscribe to the field messages.</p>
            <ReportSettings address={`https://${gateway.custom_domain}/api/whatsapp`} verify={verifyToken()} saved={data.has_whatsapp_app_secret} />
          </>
        ) : <p>With the temporary web address the portal knows that WhatsApp took a message, but not whether it was delivered. This needs the school’s own domain.</p>}
      </section>
    </aside>
  )
}
