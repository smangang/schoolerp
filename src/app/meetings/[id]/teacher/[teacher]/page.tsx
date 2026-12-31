import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/session'
import { getMeeting, getSheet } from '../../../data'
import { SheetView } from '../../../sheet-view'

export const metadata: Metadata = { title: 'Times of a teacher' }

/** For the super admin. Teachers have their own times on the page of the meeting. */
export default async function TeacherTimesPage({ params }: { params: Promise<{ id: string; teacher: string }> }) {
  const { id, teacher } = await params
  const [session, meeting] = await Promise.all([getSession(), getMeeting(id)])
  const sheet = meeting && session?.role === 'super_admin' ? await getSheet(meeting.id, teacher) : null
  if (!meeting || !sheet) notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 print:pt-0">
      <Link href={`/meetings/${meeting.id}`} className="text-primary underline underline-offset-4 print:hidden">{meeting.title}</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{sheet.teacher}</h1>
      <SheetView meeting={meeting} teacher={teacher} sheet={sheet} />
    </main>
  )
}
