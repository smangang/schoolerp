import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PrintButton } from '@/components/print-button'
import { TimingNote } from '@/components/timing-note'
import { buttonVariants } from '@/components/ui/button'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { Taken } from '@/lib/timetable'
import { isUuid } from '@/lib/admission-form'
import { getPeriods, getWeek } from '../../data'
import { WeekView } from '../../week-view'
import { Builder } from './builder'

export const metadata: Metadata = { title: 'Class timetable' }

export default async function SectionTimetablePage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ edit?: string }>
}) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const supabase = await createClient()
  const [{ data: section }, session, periods, lessons, { edit }] = await Promise.all([
    supabase.from('sections').select('section_name, class_id, classes!inner(name)').eq('id', id).maybeSingle<{ section_name: string; class_id: string; classes: { name: string } }>(),
    getSession(),
    getPeriods(),
    getWeek({ section: id }),
    searchParams,
  ])
  if (!section) notFound()
  const name = `${section.classes.name} ${section.section_name}`
  const admin = session?.role === 'super_admin'
  const editing = admin && periods.length > 0 && edit === '1'

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <style>{'@page { size: A4 landscape; margin: 10mm }'}</style>
      {/* Plain links while editing, so the browser warns about changes that are not saved. */}
      {editing ? <a href={`/timetable/section/${id}`} className="text-primary underline underline-offset-4">Stop editing</a>
        : <Link href="/timetable" className="text-primary underline underline-offset-4 print:hidden">All timetables</Link>}
      <div className="mt-3 mb-6 flex flex-wrap items-center justify-between gap-4 print:mt-0 print:mb-3">
        <h1 className="text-3xl font-bold break-words print:text-xl">Timetable of {name}</h1>
        {!editing && (
          <div className="flex gap-3 print:hidden">
            {lessons.length > 0 && <PrintButton />}
            {admin && periods.length > 0 && <Link href={`/timetable/section/${id}?edit=1`} className={buttonVariants()}>{lessons.length ? 'Edit' : 'Make the timetable'}</Link>}
          </div>
        )}
      </div>
      <TimingNote />
      {editing ? <Editing id={id} classId={section.class_id} periods={periods} lessons={lessons} />
        : lessons.length ? <WeekView periods={periods} lessons={lessons} show="teacher" />
          : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">This class has no timetable yet.</p>}
    </main>
  )
}

async function Editing({ id, classId, periods, lessons }: {
  id: string
  classId: string
  periods: Awaited<ReturnType<typeof getPeriods>>
  lessons: Awaited<ReturnType<typeof getWeek>>
}) {
  const supabase = await createClient()
  const [subjects, teachers, taken] = await Promise.all([
    supabase.from('subjects').select('id, name, type, teacher_id').eq('class_id', classId).order('name').order('type'),
    supabase.from('profiles').select('id, full_name').eq('role', 'teacher').eq('is_active', true).order('full_name'),
    supabase.rpc('timetable_taken', { except_section: id }),
  ])
  const error = subjects.error ?? teachers.error ?? taken.error
  if (error) throw new Error(`Reading what a timetable needs failed: ${error.message}`)
  if (!subjects.data!.length || !teachers.data!.length) {
    return (
      <p className="rounded-lg border border-dashed border-input p-6">
        {subjects.data!.length ? <>There are no teachers yet. <Link href="/admin/staff/new" className="text-primary underline underline-offset-4">Add a teacher</Link></>
          : <>This class has no subjects yet. <Link href={`/admin/classes/${classId}`} className="text-primary underline underline-offset-4">Add subjects</Link></>}
      </p>
    )
  }
  return (
    <Builder
      section={id}
      periods={periods}
      lessons={lessons}
      subjects={subjects.data!.map((row) => ({ id: row.id, name: row.type === 'Practical' ? `${row.name} (practical)` : row.name, teacher_id: row.teacher_id }))}
      teachers={teachers.data!.map((row) => ({ id: row.id, name: row.full_name }))}
      taken={taken.data as Taken[]}
    />
  )
}
