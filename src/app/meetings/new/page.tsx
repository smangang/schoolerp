import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getClassOptions } from '@/lib/class-options'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { MeetingForm } from '../meeting-form'

export const metadata: Metadata = { title: 'Add a meeting' }

export default async function NewMeetingPage() {
  if ((await getSession())?.role !== 'super_admin') redirect('/meetings')
  // A class without students has no parents to meet.
  const classes = (await getClassOptions()).filter(({ sections }) => sections.some(({ students }) => students))
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/meetings" className="text-primary underline underline-offset-4">All meetings</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Add a meeting</h1>
      <p className="mb-6">Parents see it at once and can book until the day before, one time with each teacher of their child.</p>
      {classes.length ? <MeetingForm classes={classes} first={today()} /> : <p>No section has students yet.</p>}
    </main>
  )
}
