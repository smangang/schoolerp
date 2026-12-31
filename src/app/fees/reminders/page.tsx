import type { Metadata } from 'next'
import Link from 'next/link'
import { formatDate } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { describeMessage, whatsAppNumber, type MessageState } from '@/lib/whatsapp'
import { ReminderForm, type Debtor } from './reminder-form'

export const metadata: Metadata = { title: 'Fee reminders' }

interface Owing {
  ready: boolean
  online: boolean
  students: (Pick<Debtor, 'id' | 'full_name' | 'class_id' | 'class_name' | 'amount' | 'since'> & { class: string; phones: string[]; off: boolean; last: (MessageState & { day: string; recent: boolean }) | null })[]
}

export default async function RemindersPage() {
  const [{ data, error }, session] = await Promise.all([(await createClient()).rpc('fee_reminder_list'), getSession()])
  if (error) throw new Error(`Reading the overdue fees failed: ${error.message}`)
  const { ready, online, students } = data as Owing
  const link = 'font-semibold text-primary underline underline-offset-4'
  const rows: Debtor[] = students.map(({ phones, off, last, since, id, full_name, class_id, class_name, amount }) => ({
    id, full_name, class_id, class_name, amount, since: formatDate(since),
    last: last && `Reminder of ${formatDate(last.day)}. ${describeMessage(last)}`, lastFailed: last?.status === 'Failed',
    blocked: off ? 'This parent wants no messages' : !whatsAppNumber(phones) ? 'No mobile number on the record' : last?.recent ? 'Can be reminded again 7 days after the last time' : null,
  }))
  const classes = [...new Map(students.map((row) => [row.class_id, row.class])).entries()].map(([id, name]) => ({ id, name }))
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/fees" className="text-primary underline underline-offset-4">Fees</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Fee reminders</h1>
      <p className="mb-6 text-muted-foreground">A WhatsApp message to the parent with the overdue amount. Nobody gets one more than once in 7 days.</p>
      {!ready ? (
        <p className="mb-6 border-l-4 border-wait bg-card px-4 py-3">Reminders need WhatsApp and a wording approved by Meta. {session?.role === 'super_admin' ? <Link href="/attendance/messages" className={link}>Set up WhatsApp</Link> : 'Ask the super admin to set this up.'}</p>
      ) : !online && <p className="mb-6 border-l-4 border-wait bg-card px-4 py-3">Internet access is off. Reminders wait up to 3 days for it.</p>}
      {rows.length ? <ReminderForm students={rows} classes={classes} ready={ready} /> : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody has overdue fees.</p>}
    </main>
  )
}
