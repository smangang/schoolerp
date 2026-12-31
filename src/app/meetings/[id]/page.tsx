import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { clock } from '@/lib/exams'
import { slotTimes } from '@/lib/meetings'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { classNames, getMeeting, getSheet } from '../data'
import { SheetView } from '../sheet-view'

export const metadata: Metadata = { title: 'Meeting' }

/** A teacher's own times, or every teacher for the super admin. */
export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const [session, meeting] = await Promise.all([getSession(), params.then(({ id }) => getMeeting(id))])
  if (!meeting || !session) notFound()
  const back = <Link href="/meetings" className="text-primary underline underline-offset-4 print:hidden">All meetings</Link>
  if (session.role === 'teacher') {
    const sheet = await getSheet(meeting.id, session.id)
    if (!sheet) notFound()
    return (
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 print:pt-0">
        {back}
        <h1 className="mt-3 text-3xl font-bold break-words">{meeting.title}<span className="hidden print:inline">, {sheet.teacher}</span></h1>
        <SheetView meeting={meeting} teacher={session.id} sheet={sheet} />
      </main>
    )
  }
  const { data, error } = await (await createClient()).rpc('meeting_teachers', { target_meeting: meeting.id })
  if (error) throw new Error(`Reading the teachers of a meeting failed: ${error.message}`)
  const teachers = data as { id: string; full_name: string; away: boolean; booked: number }[]
  const slots = slotTimes(meeting.starts, meeting.ends, meeting.slot_minutes).length
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      {back}
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold break-words">{meeting.title}</h1>
          <p className="text-lg">{formatDate(meeting.held_on)}, {clock(meeting.starts)} to {clock(meeting.ends)}, {meeting.slot_minutes} minutes each</p>
          <p>{classNames(meeting)}</p>
          {meeting.note && <p className="mt-2 break-words whitespace-pre-line text-muted-foreground">{meeting.note}</p>}
        </div>
        <Link href={`/meetings/${meeting.id}/edit`} className={buttonVariants({ variant: 'outline' })}>Change</Link>
      </div>
      <h2 className="mb-3 text-xl font-bold">Teachers</h2>
      {teachers.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {teachers.map((row) => (
            <li key={row.id}>
              <Link href={`/meetings/${meeting.id}/teacher/${row.id}`} className="flex flex-wrap justify-between gap-x-6 px-4 py-3 hover:bg-muted">
                <span className="font-semibold break-words">{row.full_name}</span>
                <span>{row.away && <span className="font-semibold text-wait">On leave that day, </span>}{row.booked} of {slots} booked</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody teaches these classes yet. Choose class teachers and subject teachers under Classes.</p>}
    </main>
  )
}
