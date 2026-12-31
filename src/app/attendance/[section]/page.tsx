import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { canMark, isSunday, pickDay, TEACHER_DAYS, type AttendanceStatus } from '@/lib/attendance'
import { formatDate, formatDateTime, today } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { DayForm } from '../day-form'
import { getSection } from '../section'
import { Register } from './register'

export const metadata: Metadata = { title: 'Register' }

export interface SheetRow {
  id: string
  full_name: string
  roll_no: number | null
  status: AttendanceStatus | null
}

export default async function RegisterPage({ params, searchParams }: {
  params: Promise<{ section: string }>
  searchParams: Promise<{ date?: string | string[] }>
}) {
  const { section } = await params
  const day = pickDay((await searchParams).date)
  const name = await getSection(section)
  if (!name) notFound()
  const [session, supabase, holidays] = await Promise.all([getSession(), createClient(), getHolidays()])
  const holiday = holidayOn(holidays, day)
  const [sheet, last] = await Promise.all([
    supabase.rpc('attendance_sheet', { target_section: section, day }),
    supabase.from('attendance').select('marked_at, profiles(full_name)').eq('section_id', section).eq('date', day)
      .order('marked_at', { ascending: false }).limit(1).maybeSingle<{ marked_at: string; profiles: { full_name: string } | null }>(),
  ])
  if (sheet.error || last.error) throw new Error(`Reading a register failed: ${(sheet.error ?? last.error)?.message}`)
  const rows = sheet.data as SheetRow[]
  const editable = canMark(session?.role, day)

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <Link href={`/attendance?date=${day}`} className="text-primary underline underline-offset-4">All sections</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{name}</h1>
          <p className="text-muted-foreground">{day === today() ? 'Today, ' : ''}{formatDate(day)}</p>
          <Link href={`/attendance/${section}/month?month=${day.slice(0, 7)}`} className="text-primary underline underline-offset-4">Month register</Link>
        </div>
        <DayForm day={day} />
      </div>
      {last.data ? (
        <p className="mb-4 text-muted-foreground">Last saved {formatDateTime(last.data.marked_at)}{last.data.profiles && ` by ${last.data.profiles.full_name}`}</p>
      ) : (
        <p className="mb-4 font-semibold text-wait">Not marked yet{holiday ? `. This day is a holiday: ${holiday.name}` : isSunday(day) && '. This day is a Sunday'}</p>
      )}
      {!editable && session?.role === 'teacher' && <p className="mb-4">Teachers can change the last {TEACHER_DAYS} days. Ask the super admin to correct an older one.</p>}
      {rows.length ? (
        <Register key={`${section} ${day}`} section={section} name={name} day={day} rows={rows} saved={Boolean(last.data)} editable={editable} canClear={session?.role === 'super_admin'} />
      ) : (
        <p className="mb-16 rounded-lg border border-dashed border-input p-6 text-muted-foreground">There are no students to show in this section.</p>
      )}
    </main>
  )
}
