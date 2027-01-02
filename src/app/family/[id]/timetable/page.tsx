import type { Metadata } from 'next'
import { getPeriods } from '@/app/timetable/data'
import { WeekView } from '@/app/timetable/week-view'
import { PrintButton } from '@/components/print-button'
import { TimingNote } from '@/components/timing-note'
import { today } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { DAYS, weekday, type NamedLesson } from '@/lib/timetable'
import { className, getChild } from '../../data'

export const metadata: Metadata = { title: 'Timetable' }

export default async function ChildTimetable({ params }: { params: Promise<{ id: string }> }) {
  const child = await getChild((await params).id)
  const supabase = await createClient()
  const [periods, { data, error: failed }, covers] = await Promise.all([getPeriods(), supabase.rpc('family_timetable', { target_student: child.id }), supabase.rpc('family_covers', { target_student: child.id })])
  const error = failed ?? covers.error
  if (error) throw new Error(`Reading a child's timetable failed: ${error.message}`)
  const lessons = data as NamedLesson[]
  const changes = covers.data as { day: string; period: number; subject: string; teacher: string }[]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Timetable, {className(child)}</h1>
        {lessons.length > 0 && <div className="hidden md:block"><PrintButton /></div>}
      </div>
      <TimingNote />
      {changes.length > 0 && (
        <section aria-labelledby="changes" className="mb-6 max-w-3xl border-l-4 border-primary bg-card px-5 py-4 print:hidden">
          <h2 id="changes" className="font-semibold">Other teachers this week</h2>
          <ul>{changes.map(({ day, period, subject, teacher }) => <li key={`${day} ${period}`} className="break-words">{day === today() ? 'Today' : DAYS[weekday(day) - 1]}, period {period}, {subject}: {teacher}</li>)}</ul>
        </section>
      )}
      {lessons.length ? <WeekView periods={periods} lessons={lessons} show="teacher" /> : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">The school has not made this timetable yet.</p>}
    </main>
  )
}
