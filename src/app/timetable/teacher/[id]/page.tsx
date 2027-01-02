import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PrintButton } from '@/components/print-button'
import { TimingNote } from '@/components/timing-note'
import { isUuid } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'
import { getPeriods, getWeek } from '../../data'
import { WeekView } from '../../week-view'

export const metadata: Metadata = { title: 'Teacher timetable' }

export default async function TeacherTimetablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const [{ data: person }, periods, lessons] = await Promise.all([
    (await createClient()).from('profiles').select('full_name').eq('id', id).in('role', ['teacher', 'accountant', 'super_admin']).maybeSingle(),
    getPeriods(),
    getWeek({ teacher: id }),
  ])
  if (!person) notFound()
  const sections = [...new Map(lessons.map(({ section_id, section }) => [section_id, section]))]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <style>{'@page { size: A4 landscape; margin: 10mm }'}</style>
      <Link href="/timetable" className="text-primary underline underline-offset-4 print:hidden">All timetables</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center justify-between gap-4 print:mt-0 print:mb-3">
        <h1 className="text-3xl font-bold break-words print:text-xl">Timetable of {person.full_name}</h1>
        <div className="print:hidden"><PrintButton /></div>
      </div>
      <TimingNote />
      <WeekView periods={periods} lessons={lessons} show="section" />
      {sections.length > 0 && (
        <p className="mt-5 flex flex-wrap gap-x-5 print:hidden">Open a class: {sections.map(([section, name]) => <Link key={section} href={`/timetable/section/${section}`} className="text-primary underline underline-offset-4">{name}</Link>)}</p>
      )}
    </main>
  )
}
