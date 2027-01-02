import type { Metadata } from 'next'
import Link from 'next/link'
import { PrintButton } from '@/components/print-button'
import { TimingNote } from '@/components/timing-note'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { DAYS, shortTime, weekday } from '@/lib/timetable'
import { getMyCovers, getPeriods, getWeek } from './data'
import { WeekView } from './week-view'

export const metadata: Metadata = { title: 'Timetable' }

interface ClassRow {
  id: string
  name: string
  sections: { id: string; section_name: string; timetables: { count: number }[] }[]
}
interface TeacherRow { id: string; full_name: string; role: string; is_active: boolean; timetables: { count: number }[] }

export default async function TimetablePage() {
  const [session, supabase, periods] = await Promise.all([getSession(), createClient(), getPeriods()])
  const teacher = session!.role === 'teacher'
  const admin = session!.role === 'super_admin'
  const [classes, people, own, covers] = await Promise.all([
    supabase.from('classes').select('id, name, sections(id, section_name, timetables(count))').order('sort_order').order('name')
      .order('section_name', { referencedTable: 'sections' }).returns<ClassRow[]>(),
    teacher ? null : supabase.from('profiles').select('id, full_name, role, is_active, timetables(count)').in('role', ['teacher', 'accountant', 'super_admin']).order('full_name').returns<TeacherRow[]>(),
    teacher ? getWeek({ teacher: session!.id }) : [],
    teacher ? getMyCovers() : [],
  ])
  const error = classes.error ?? people?.error
  if (error) throw new Error(`Reading timetables failed: ${error.message}`)
  const total = periods.length * DAYS.length
  const withSections = classes.data!.filter(({ sections }) => sections.length)
  const staff = (people?.data ?? []).map((person) => ({ ...person, lessons: person.timetables[0]?.count ?? 0, here: person.role === 'teacher' && person.is_active }))
  const left = staff.filter(({ here, lessons }) => !here && lessons)

  if (!periods.length) {
    return (
      <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
        <h1 className="mb-6 text-3xl font-bold">Timetable</h1>
        <div className="space-y-4 rounded-lg border border-dashed border-input p-6">
          <p>{admin ? 'Set the school timings first. They are the same for every class.' : 'The timetable is not ready yet. The super admin sets it up.'}</p>
          {admin && <Link href="/admin/settings/timings" className={buttonVariants()}>Set school timings</Link>}
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6 print:max-w-none print:p-0">
      <style>{'@page { size: A4 landscape; margin: 10mm }'}</style>
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6 print:p-0 print:pb-3">
        <h1 className="text-3xl font-bold print:text-xl">{teacher ? `Timetable of ${session!.name}` : 'Timetable'}</h1>
        <div className="flex gap-3 print:hidden">
          {admin && <Link href="/timetable/cover" className={buttonVariants({ variant: 'outline' })}>Substitutes</Link>}
          {admin && <Link href="/admin/settings/timings" className={buttonVariants({ variant: 'outline' })}>School timings</Link>}
          {teacher && own.length > 0 && <PrintButton />}
        </div>
      </div>

      <TimingNote />
      {covers.length > 0 && (
        <section aria-labelledby="covers" className="mb-8 max-w-3xl print:hidden">
          <h2 id="covers" className="mb-3 text-xl font-bold">Lessons you take for others</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {covers.map((row) => (
              <li key={`${row.day} ${row.period}`} className="grid gap-x-6 px-4 py-3 leading-snug sm:grid-cols-[14rem_1fr]">
                <span><span className="font-semibold">{row.day === today() ? 'Today' : `${DAYS[weekday(row.day) - 1]}, ${formatDate(row.day)}`}</span><span className="block text-muted-foreground">Period {row.period}, {shortTime(row.start_time)} to {shortTime(row.end_time)}</span></span>
                <span className="min-w-0 break-words"><span className="font-semibold">{row.section}</span>, {row.subject}{row.room && `, ${row.room}`}<span className="block text-muted-foreground">For {row.absent}{row.day === today() && <>. <Link href={`/attendance/${row.section_id}`} className="text-primary underline underline-offset-4">Attendance</Link></>}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {teacher && (own.length
        ? <WeekView periods={periods} lessons={own} show="section" />
        : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">You have no lessons in the timetable yet.</p>)}
      {left.length > 0 && (
        <div className="mb-8 border-l-4 border-wait bg-card px-5 py-4">
          <p className="font-semibold">Some lessons need a new teacher</p>
          <ul>{left.map(({ id, full_name, lessons }) => <li key={id}><Link href={`/timetable/teacher/${id}`} className="text-primary underline underline-offset-4">{full_name}</Link> no longer teaches here but still has {lessons === 1 ? '1 lesson' : `${lessons} lessons`}.</li>)}</ul>
        </div>
      )}

      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-2 print:hidden">
        <section aria-labelledby="sections" className={teacher ? 'mt-10' : undefined}>
          <h2 id="sections" className="mb-3 text-xl font-bold">Classes</h2>
          {withSections.length ? (
            <ul className="divide-y rounded-lg border bg-card">
              {withSections.flatMap(({ name, sections }) => sections.map(({ id, section_name, timetables }) => {
                const filled = timetables[0]?.count ?? 0
                return (
                  <li key={id}>
                    <Link href={`/timetable/section/${id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted">
                      <span className="font-semibold">{name} {section_name}</span>
                      <span className={filled ? 'text-muted-foreground' : 'text-wait'}>{filled ? `${filled} of ${total} periods` : 'Not started'}</span>
                    </Link>
                  </li>
                )
              }))}
            </ul>
          ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No class has sections yet. {admin && <Link href="/admin/classes" className="text-primary underline underline-offset-4">Add them under Classes</Link>}</p>}
        </section>
        {!teacher && (
          <section aria-labelledby="teachers">
            <h2 id="teachers" className="mb-3 text-xl font-bold">Teachers</h2>
            {staff.some(({ here }) => here) ? (
              <ul className="divide-y rounded-lg border bg-card">
                {staff.filter(({ here }) => here).map(({ id, full_name, lessons }) => (
                  <li key={id}>
                    <Link href={`/timetable/teacher/${id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted">
                      <span className="min-w-0 font-semibold break-words">{full_name}</span>
                      <span className="shrink-0 text-muted-foreground">{lessons === 1 ? '1 lesson a week' : `${lessons} lessons a week`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">There are no teachers yet.</p>}
          </section>
        )}
      </div>
    </main>
  )
}
