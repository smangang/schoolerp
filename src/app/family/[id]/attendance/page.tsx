import type { Metadata } from 'next'
import Link from 'next/link'
import { getYearAttendance } from '@/app/admin/students/[id]/attendance-summary'
import { attended, ATTENDANCE_LABEL, ATTENDANCE_STATUSES, daysOf, describeCounts, isSunday, pickMonth, shiftMonth, type AttendanceStatus } from '@/lib/attendance'
import { formatDate, today } from '@/lib/dates'
import { monthName } from '@/lib/fees'
import { getHolidays } from '@/lib/holiday-data'
import { holidayDays, holidayOn } from '@/lib/holidays'
import { createClient } from '@/lib/supabase/server'
import { DAYS } from '@/lib/timetable'
import { cn } from '@/lib/utils'
import { getChild } from '../../data'

export const metadata: Metadata = { title: 'Attendance' }

const LOOK: Record<AttendanceStatus, string> = {
  Present: 'bg-card text-open', Absent: 'bg-closed text-on-status', Late: 'bg-card font-bold text-wait', Excused: 'bg-card font-bold',
}

export default async function ChildAttendance({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [child, query] = [await getChild((await params).id), await searchParams]
  const now = today(), month = pickMonth(query.month, now), days = daysOf(month)
  const [year, holidays, { data, error }] = await Promise.all([
    getYearAttendance(child.id),
    getHolidays(),
    (await createClient()).from('attendance').select('date, status').eq('student_id', child.id).gte('date', days[0]).lte('date', days.at(-1)!).returns<{ date: string; status: AttendanceStatus }[]>(),
  ])
  if (error) throw new Error(`Reading a month of attendance failed: ${error.message}`)
  const total = attended(year.days.map(({ status }) => status))
  const on = new Map(data.map(({ date, status }) => [date, status]))
  const counts = Object.fromEntries(ATTENDANCE_STATUSES.map((status) => [status, data.filter((row) => row.status === status).length])) as Record<AttendanceStatus, number>
  // Weeks start on Monday, as in the timetable.
  const before = (new Date(`${days[0]}T00:00:00Z`).getUTCDay() + 6) % 7
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Attendance</h1>
      <p className="mt-2 mb-8 text-lg">{total.days ? <><strong>{total.percent}%</strong>, {total.came} of {total.days} days</> : 'Not marked yet'}<span className="block text-base text-muted-foreground">{year.period}</span></p>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="text-xl font-bold">{monthName(month)}</h2>
        <nav aria-label="Month" className="flex gap-5">
          <Link href={`?month=${shiftMonth(month, -1)}`} className={link}>Previous month</Link>
          {month < now.slice(0, 7) && <Link href={`?month=${shiftMonth(month, 1)}`} className={link}>Next month</Link>}
        </nav>
      </div>
      <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-base text-muted-foreground">
        {[...DAYS, 'Sunday'].map((name) => <span key={name}>{name.slice(0, 3)}</span>)}
      </div>
      <ol className="mt-1 grid grid-cols-7 gap-1">
        {days.map((day, i) => {
          const status = on.get(day), holiday = status ? undefined : holidayOn(holidays, day)
          return (
            <li key={day} style={i ? undefined : { gridColumnStart: before + 1 }} aria-label={`${formatDate(day)}, ${status ? ATTENDANCE_LABEL[status].label.toLowerCase() : holiday ? `holiday, ${holiday.name}` : 'not marked'}`} title={holiday?.name} className={cn('flex h-14 flex-col items-center justify-center rounded-md border leading-tight', status ? LOOK[status] : 'border-dashed text-muted-foreground', isSunday(day) && !status && 'border-transparent bg-muted', day === now && 'outline-2 outline-primary')}>
              <span className="tabular-nums">{Number(day.slice(8))}</span>
              {status && <span className="text-sm">{ATTENDANCE_LABEL[status].short}</span>}
              {holiday && <span className="text-sm">Off</span>}
            </li>
          )
        })}
      </ol>
      <p className="mt-4">{data.length ? describeCounts(counts) : 'No day of this month is marked.'}</p>
      {holidays.filter(({ starts, ends }) => starts <= days.at(-1)! && ends >= days[0]).reverse().map((row) => <p key={row.id} className="text-muted-foreground">{row.name}, {holidayDays(row)}</p>)}
      <p className="mt-4"><Link href={`/family/${child.id}/holidays`} className={link}>Coming holidays</Link></p>
    </main>
  )
}
