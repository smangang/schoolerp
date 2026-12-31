import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { getTargets } from '../data'
import { HomeworkForm } from '../homework-form'

export const metadata: Metadata = { title: 'Set homework' }

export default async function NewHomeworkPage() {
  const session = await getSession()
  if (session?.role !== 'teacher') redirect('/homework')
  const targets = await getTargets(session.id)
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/homework" className="text-primary underline underline-offset-4">All homework</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Set homework</h1>
      {targets.length ? <HomeworkForm targets={targets} /> : <p>You have no subjects yet. Ask the super admin to give you a subject or lessons in the timetable.</p>}
    </main>
  )
}
