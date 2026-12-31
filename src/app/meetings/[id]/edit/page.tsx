import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getClassOptions } from '@/lib/class-options'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { getMeeting } from '../../data'
import { MeetingForm } from '../../meeting-form'

export const metadata: Metadata = { title: 'Change meeting' }

export default async function ChangeMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const [session, meeting, all] = await Promise.all([getSession(), params.then(({ id }) => getMeeting(id)), getClassOptions()])
  if (!meeting || session?.role !== 'super_admin') notFound()
  const chosen = meeting.meeting_classes.map(({ class_id }) => class_id)
  const classes = all.filter(({ id, sections }) => chosen.includes(id) || sections.some(({ students }) => students))
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/meetings/${meeting.id}`} className="text-primary underline underline-offset-4">Back to the meeting</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Change meeting</h1>
      <MeetingForm classes={classes} first={today()} saved={{ ...meeting, starts: meeting.starts.slice(0, 5), ends: meeting.ends.slice(0, 5), classes: chosen }} />
    </main>
  )
}
