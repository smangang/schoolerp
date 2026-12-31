import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ATTENDANCE_LABEL, attended, daysOf, isSunday, pickMonth, shiftMonth, type AttendanceStatus } from '@/lib/attendance'
import { today } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { getSection } from '../../section'
import { PrintButton } from '@/components/print-button'

export const metadata: Metadata = { title: 'Month register' }

interface Row {
  id: string
  full_name: string
  roll_no: number | null
  days: Record<string, AttendanceStatus>
}

const COLOR: Record<AttendanceStatus, string> = { Present: '', Absent: 'font-bold text-closed', Late: 'text-wait', Excused: 'text-primary' }

export default async function MonthPage({ params, searchParams }: {
  params: Promise<{ section: string }>
  searchParams: Promise<{ month?: string | string[] }>
}) {
  const { section } = await params
  const month = pickMonth((await searchParams).month)
  const name = await getSection(section)
  if (!name) notFound()
  const holidays = await getHolidays()
  const free = (day: string) => isSunday(day) || Boolean(holidayOn(holidays, day))
  const { data, error } = await (await createClient()).rpc('attendance_month', { target_section: section, first_day: `${month}-01` })
  if (error) throw new Error(`Reading a month of attendance failed: ${error.message}`)
  const rows = data as Row[]
  const days = daysOf(month)
  const title = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
  const marked = days.filter((_, i) => rows.some((row) => row.days[i + 1])).length

  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <style>{'@page { size: A4 landscape; margin: 10mm }'}</style>
      <Link href={`/attendance/${section}`} className="text-primary underline underline-offset-4 print:hidden">Daily register</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-end justify-between gap-4 print:mt-0 print:mb-3">
        <div>
          <h1 className="text-3xl font-bold print:text-xl">{name}, {title}</h1>
          <p className="text-muted-foreground">{marked === 1 ? '1 day marked' : `${marked} days marked`}. P present, A absent, Lt late, Lv leave. Late counts as attended.</p>
        </div>
        <nav aria-label="Months" className="flex flex-wrap items-center gap-5 print:hidden">
          <Link href={`?month=${shiftMonth(month, -1)}`} className="text-primary underline underline-offset-4">Previous month</Link>
          {month < today().slice(0, 7) && <Link href={`?month=${shiftMonth(month, 1)}`} className="text-primary underline underline-offset-4">Next month</Link>}
          <PrintButton />
        </nav>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card print:overflow-visible print:rounded-none">
          <table className="w-full border-collapse text-center text-sm tabular-nums print:text-[8pt]">
            <thead>
              <tr className="border-b">
                <th scope="col" className="sticky left-0 min-w-36 bg-card px-3 py-2 text-left">Student</th>
                {days.map((day, i) => <th key={day} scope="col" title={holidayOn(holidays, day)?.name} className={cn('min-w-7 py-2', free(day) && 'bg-muted text-muted-foreground')}>{i + 1}</th>)}
                <th scope="col" className="px-2 py-2">Attended</th>
                <th scope="col" className="px-2 py-2">%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const total = attended(Object.values(row.days))
                return (
                  <tr key={row.id} className="border-b last:border-b-0 print:break-inside-avoid">
                    <th scope="row" className="sticky left-0 bg-card px-3 py-1.5 text-left font-semibold print:py-0.5">{row.roll_no && <span className="mr-2 font-normal text-muted-foreground">{row.roll_no}</span>}{row.full_name}</th>
                    {days.map((day, i) => {
                      const status = row.days[i + 1]
                      return <td key={day} className={cn('border-l', free(day) && 'bg-muted', status && COLOR[status])}>{status && <abbr title={ATTENDANCE_LABEL[status].label} className="no-underline">{ATTENDANCE_LABEL[status].letter}</abbr>}</td>
                    })}
                    <td className="border-l px-2 whitespace-nowrap">{total.days ? `${total.came} of ${total.days}` : ''}</td>
                    <td className="border-l px-2">{total.percent}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">There are no students to show in this section.</p>}
    </main>
  )
}
