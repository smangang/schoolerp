import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { CoverLesson, CoverTeacher } from '@/lib/cover'
import { formatDate, isDate, today } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { DAYS, weekday } from '@/lib/timetable'
import { getPeriods } from '../data'
import { AwayForm, CoverForm } from './cover-form'

export const metadata: Metadata = { title: 'Substitutes' }

export default async function CoverPage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  if ((await getSession())?.role !== 'super_admin') redirect('/timetable')
  const { date } = await searchParams
  const now = today(), day = typeof date === 'string' && isDate(date) ? date : now, past = day < now
  const [periods, { data, error }, holidays] = await Promise.all([getPeriods(day), (await createClient()).rpc('cover_day', { day }), getHolidays()])
  const holiday = holidayOn(holidays, day)
  if (error) throw new Error(`Reading the substitutes failed: ${error.message}`)
  const { lessons, teachers } = data as { lessons: CoverLesson[]; teachers: CoverTeacher[] }
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <Link href="/timetable" className="text-primary underline underline-offset-4 print:hidden">Timetable</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Substitutes</h1>
          <p className="text-lg">{DAYS[weekday(day) - 1] ?? 'Sunday'}, {formatDate(day)}{day === now && <span className="print:hidden">, today</span>}</p>
          {holiday && <p className="font-semibold break-words">Holiday: {holiday.name}</p>}
        </div>
        {/* A plain form, so leaving with unsaved choices brings up the browser's warning. */}
        <form className="flex items-end gap-3 print:hidden">
          <div>
            <label htmlFor="date" className="mb-1 block font-semibold">Day</label>
            <Input id="date" name="date" type="date" defaultValue={day} key={day} className="w-44" required />
          </div>
          <Button variant="outline">Show</Button>
        </form>
      </div>
      {lessons.length
        ? <CoverForm key={day} day={day} lessons={lessons} teachers={teachers} periods={periods} past={past} />
        : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{holiday && !past ? 'There are no lessons on a holiday.' : past ? 'Nobody took a lesson for another teacher on this day.' : 'No teacher with lessons on this day has approved leave.'}</p>}
      {!past && !holiday && <AwayForm key={`away ${day}`} day={day} teachers={teachers.filter(({ half }) => !half)} />}
    </main>
  )
}
