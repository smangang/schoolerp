import Link from 'next/link'
import { formatDate } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { addDays } from '@/lib/homework'
import { describeDays, describeSpan, KIND_LABEL, leaveDays, weekday, workingDates } from '@/lib/leave'
import { createClient } from '@/lib/supabase/server'
import { DAYS, type NamedLesson } from '@/lib/timetable'
import { getYear, LEAVE, type Leave } from './data'
import { Decide } from './leave-forms'

const PAGE = 20
const SOON = 14

/** What the super admin sees: requests to decide, who is away, and earlier decisions. HR sees the same and decides nothing. */
export async function StaffLeave({ now, page, path = '/leave', decides = true }: { now: string; page: number; path?: string; decides?: boolean }) {
  const supabase = await createClient()
  const [year, holidays] = await Promise.all([getYear(now), getHolidays()])
  const [waiting, away, earlier, inYear] = await Promise.all([
    supabase.from('staff_leave').select(LEAVE).eq('status', 'Pending').order('starts').order('id').returns<Leave[]>(),
    supabase.from('staff_leave').select(LEAVE).eq('status', 'Approved').gte('ends', now).lte('starts', addDays(now, SOON)).order('starts').order('id').returns<Leave[]>(),
    supabase.from('staff_leave').select(LEAVE, { count: 'exact' }).in('status', ['Approved', 'Declined']).order('decided_at', { ascending: false }).order('id').range((page - 1) * PAGE, page * PAGE - 1).returns<Leave[]>(),
    supabase.from('staff_leave').select('staff_id, starts, ends, half_day').eq('status', 'Approved').gte('ends', year.start_date).lte('starts', year.end_date).returns<Pick<Leave, 'staff_id' | 'starts' | 'ends' | 'half_day'>[]>(),
  ])
  // PGRST103: a page after the last one.
  const error = waiting.error ?? away.error ?? inYear.error ?? (earlier.error?.code === 'PGRST103' ? null : earlier.error)
  if (error) throw new Error(`Reading leave failed: ${error.message}`)
  const teachers = !decides ? [] : [...new Set([...waiting.data!, ...away.data!].filter(({ staff }) => staff.role === 'teacher').map(({ staff_id }) => staff_id))]
  const lessons = new Map(await Promise.all(teachers.map(async (id) => {
    const { data, error } = await supabase.rpc('timetable_week', { target_section: null, target_teacher: id })
    if (error) throw new Error(`Reading a timetable failed: ${error.message}`)
    return [id, data as NamedLesson[]] as const
  })))
  const taken = (id: string) => inYear.data!.filter(({ staff_id }) => staff_id === id).reduce((days, row) => days + leaveDays(row, year.start_date, year.end_date, holidays), 0)

  const cover = (row: Leave) => {
    // From today on, one line for each weekday. A week shows every lesson there is.
    const dates = workingDates(row, now, row.ends, holidays).slice(0, DAYS.length)
    const lines = dates.map((date) => ({ day: weekday(date), lessons: (lessons.get(row.staff_id) ?? []).filter(({ day }) => day === weekday(date)).sort((a, b) => a.period - b.period) })).filter((line) => line.lessons.length)
    return lines.length > 0 && (
      <div className="mt-2">
        <p className="font-semibold">Lessons to cover{row.half_day && ', on the whole day'}</p>
        <ul>{lines.map(({ day, lessons }) => <li key={day} className="break-words"><span className="text-muted-foreground">{DAYS[day - 1]}:</span> {lessons.map(({ period, section, subject }) => `period ${period} ${section} ${subject}`).join(', ')}</li>)}</ul>
      </div>
    )
  }
  const facts = (row: Leave) => (
    <>
      <p className="text-lg font-semibold break-words">{row.staff.full_name}</p>
      <p>{describeSpan(row)}, {describeDays(leaveDays(row, undefined, undefined, holidays))}. {KIND_LABEL[row.kind]}</p>
      <p className="break-words whitespace-pre-line text-muted-foreground">{row.reason}</p>
    </>
  )
  const total = earlier.count ?? 0
  const link = 'text-primary underline underline-offset-4'

  return (
    <>
      {decides && <Link href="/admin/staff" className={link}>Staff</Link>}
      <h1 className={decides ? 'mt-3 mb-6 text-3xl font-bold' : 'mb-6 text-3xl font-bold'}>{decides ? 'Leave' : 'Staff leave'}</h1>
      <section aria-labelledby="waiting">
        <h2 id="waiting" className="mb-3 text-xl font-bold">{decides ? 'To decide' : 'Waiting for the super admin'}</h2>
        {waiting.data!.length ? (
          <ul className="space-y-4">
            {waiting.data!.map((row) => (
              <li key={row.id} className="rounded-lg border bg-card px-5 py-4">
                {facts(row)}
                <p className="mt-2">Approved so far in {year.name}: {taken(row.staff_id) ? describeDays(taken(row.staff_id)) : 'none'}</p>
                {cover(row)}
                {decides && <Decide id={row.id} name={row.staff.full_name} status="Pending" />}
              </li>
            ))}
          </ul>
        ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No requests are waiting. Staff ask under Your leave.</p>}
      </section>
      {away.data!.length > 0 && (
        <section aria-labelledby="away" className="mt-10">
          <h2 id="away" className="mb-3 text-xl font-bold">Away now or in the next {SOON} days</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {away.data!.map((row) => (
              <li key={row.id} className="px-5 py-4">
                <p className="flex flex-wrap justify-between gap-x-6"><span className="text-lg font-semibold break-words">{row.staff.full_name}</span>{row.starts <= now && <span className="font-semibold text-wait">Away today</span>}</p>
                <p>{describeSpan(row)}{row.half_day && ', half a day'}</p>
                {cover(row)}
                {decides && row.staff.role === 'teacher' && <Link href={`/timetable/cover?date=${row.starts > now ? row.starts : now}`} className={link}>Choose substitutes</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(total > 0 || page > 1) && (
        <section aria-labelledby="decided" className="mt-10">
          <h2 id="decided" className="mb-3 text-xl font-bold">Decided</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {(earlier.data ?? []).map((row) => (
              <li key={row.id} className="px-5 py-4">
                {facts(row)}
                {row.reply && <p className="mt-2 border-l-4 border-primary pl-3 break-words whitespace-pre-line">{row.reply}</p>}
                <p className="mt-1"><span className={row.status === 'Approved' ? 'font-semibold text-open' : 'font-semibold text-destructive'}>{row.status}</span><span className="text-muted-foreground">, asked on {formatDate(row.created_at)}</span></p>
                {decides && <Decide id={row.id} name={row.staff.full_name} status={row.status} />}
              </li>
            ))}
          </ul>
          {(total > PAGE || page > 1) && (
            <nav aria-label="Pages" className="mt-6 flex justify-between">
              {page > 1 ? <Link href={`${path}?page=${page - 1}`} className={link}>Previous page</Link> : <span />}
              {total > page * PAGE && <Link href={`${path}?page=${page + 1}`} className={link}>Next page</Link>}
            </nav>
          )}
        </section>
      )}
    </>
  )
}
