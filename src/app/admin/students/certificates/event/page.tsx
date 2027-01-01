import type { Metadata } from 'next'
import Link from 'next/link'
import { today } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { EventForm, type SectionStudents } from './event-form'

export const metadata: Metadata = { title: 'Certificates for an event' }

export default async function EventCertificatesPage() {
  const { data, error } = await (await createClient()).rpc('students_by_section')
  if (error) throw new Error(`Reading the students failed: ${error.message}`)
  const sections = data as SectionStudents[]
  return (
    <main className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/students/certificates" className="text-primary underline underline-offset-4">All certificates</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Certificates for an event</h1>
      <p className="mb-6 max-w-2xl text-muted-foreground">For a quiz, a competition or a sports day. Choose the students from any class, and print all certificates together.</p>
      {sections.length ? <EventForm sections={sections} today={today()} /> : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No students are in a section yet.</p>}
    </main>
  )
}
