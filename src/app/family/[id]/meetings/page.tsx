import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatDate } from '@/lib/dates'
import { clock } from '@/lib/exams'
import { slotTimes } from '@/lib/meetings'
import { getSession } from '@/lib/session'
import { getChild, getMeetings } from '../../data'
import { Book } from './book'

export const metadata: Metadata = { title: 'Parent-teacher meeting' }

export default async function ChildMeetings({ params }: { params: Promise<{ id: string }> }) {
  const [child, session] = [await getChild((await params).id), await getSession()]
  if (session?.role !== 'parent') notFound()
  const meetings = await getMeetings(child.id)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/family/${child.id}`} className="text-primary underline underline-offset-4">Overview</Link>
      {!meetings.length && <><h1 className="mt-3 mb-6 text-3xl font-bold">Parent-teacher meeting</h1><p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No meeting is planned.</p></>}
      {meetings.map((meeting) => {
        const slots = slotTimes(meeting.starts, meeting.ends, meeting.slot_minutes)
        return (
          <section key={meeting.id} className="mt-3 mb-12">
            <h1 className="text-3xl font-bold break-words">{meeting.title}</h1>
            <p className="text-lg">{formatDate(meeting.held_on)}, {clock(meeting.starts)} to {clock(meeting.ends)}</p>
            {meeting.note && <p className="break-words whitespace-pre-line">{meeting.note}</p>}
            <p className="mt-2 mb-5 text-muted-foreground">{meeting.open ? `Book ${meeting.slot_minutes} minutes with each teacher of ${child.full_name} you want to meet, until the day before.` : 'Booking has closed. To change something, please call the school.'}</p>
            {meeting.teachers.length ? (
              <ul className="space-y-4">
                {meeting.teachers.map((teacher) => (
                  <li key={teacher.id} className="rounded-lg border bg-card px-5 py-4">
                    <h2 className="text-xl font-bold break-words">{teacher.full_name}</h2>
                    <p className="text-muted-foreground">{teacher.subjects}</p>
                    {teacher.booked && <p className="mt-1 text-lg font-semibold text-open">Booked for {clock(teacher.booked)}</p>}
                    {teacher.away && <p className="mt-1 font-semibold text-wait">Away that day{teacher.booked && '. Please call the school.'}</p>}
                    {meeting.open && !(teacher.away && !teacher.booked) && (
                      <Book meeting={meeting.id} student={child.id} teacher={{ id: teacher.id, name: teacher.full_name }} booked={teacher.booked}
                        free={teacher.away ? [] : slots.filter((slot) => !teacher.taken.includes(slot) && !meeting.busy.includes(slot)).map((slot) => ({ value: slot, label: clock(slot) }))} />
                    )}
                    {!meeting.open && !teacher.booked && !teacher.away && <p className="mt-1">Not booked</p>}
                  </li>
                ))}
              </ul>
            ) : <p>No teachers are set for this class yet. Please ask the school.</p>}
          </section>
        )
      })}
    </main>
  )
}
