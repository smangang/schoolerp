import type { Metadata } from 'next'
import { getPeriods } from '@/app/timetable/data'
import { WeekView } from '@/app/timetable/week-view'
import { PrintButton } from '@/components/print-button'
import { createClient } from '@/lib/supabase/server'
import type { NamedLesson } from '@/lib/timetable'
import { className, getChild } from '../../data'

export const metadata: Metadata = { title: 'Timetable' }

export default async function ChildTimetable({ params }: { params: Promise<{ id: string }> }) {
  const child = await getChild((await params).id)
  const [periods, { data, error }] = await Promise.all([getPeriods(), (await createClient()).rpc('family_timetable', { target_student: child.id })])
  if (error) throw new Error(`Reading a child's timetable failed: ${error.message}`)
  const lessons = data as NamedLesson[]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Timetable, {className(child)}</h1>
        {lessons.length > 0 && <div className="hidden md:block"><PrintButton /></div>}
      </div>
      {lessons.length ? <WeekView periods={periods} lessons={lessons} show="teacher" /> : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">The school has not made this timetable yet.</p>}
    </main>
  )
}
