import type { Metadata } from 'next'
import Link from 'next/link'
import { describeCounts, pickDay } from '@/lib/attendance'
import { formatDate, today } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { describeMessage, type MessageState } from '@/lib/whatsapp'
import { DayForm } from './day-form'

export const metadata: Metadata = { title: 'Attendance' }
const MOST_ABSENT = 500

interface Overview {
  section_id: string
  class_name: string
  section_name: string
  class_teacher: string | null
  is_class_teacher: boolean
  students: number
  present: number
  absent: number
  late: number
  excused: number
}
interface AbsentRow {
  section_id: string
  students: { id: string; full_name: string; roll_no: number | null; guardian_name: string | null; guardian_phone: string | null }
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const day = pickDay((await searchParams).date)
  const [session, supabase, holidays] = await Promise.all([getSession(), createClient(), getHolidays()])
  const holiday = holidayOn(holidays, day)
  const teacher = session?.role === 'teacher'
  const [overview, absent, unplaced, sent, settings] = await Promise.all([
    supabase.rpc('attendance_overview', { day }).returns<Overview[]>(),
    supabase.from('attendance').select('section_id, students!inner(id, full_name, roll_no, guardian_name, guardian_phone)', { count: 'exact' })
      .eq('date', day).eq('status', 'Absent').limit(MOST_ABSENT).returns<AbsentRow[]>(),
    teacher ? null : supabase.from('students').select('id', { count: 'exact', head: true }).eq('status', 'Active').is('section_id', null),
    teacher ? null : supabase.from('outbound_queue').select('student_id, status, delivery, error').eq('day', day).eq('kind', 'absence').limit(1000).returns<(MessageState & { student_id: string })[]>(),
    session?.role === 'super_admin' ? supabase.from('system_settings').select('whatsapp_enabled, whatsapp_error').maybeSingle<{ whatsapp_enabled: boolean; whatsapp_error: string | null }>() : null,
  ])
  const error = overview.error ?? absent.error ?? unplaced?.error ?? sent?.error ?? settings?.error
  if (error) throw new Error(`Reading attendance failed: ${error.message}`)
  const all = overview.data as unknown as Overview[]
  // A section with nobody in it has no register to take.
  const sections = all.filter((row) => row.students || taken(row))
  const waiting = sections.filter((row) => !taken(row)).length
  // A school that opens on a holiday after all marks its sections as usual.
  const closed = holiday && waiting === sections.length
  const absentRows = absent.data ?? []
  const messages = new Map(sent?.data?.map((row) => [row.student_id, row]))
  const groups = sections
    .map((row) => ({
      row,
      people: absentRows.filter(({ section_id }) => section_id === row.section_id).map(({ students }) => students)
        .sort((a, b) => (a.roll_no ?? 1e5) - (b.roll_no ?? 1e5) || a.full_name.localeCompare(b.full_name)),
    }))
    .filter(({ people }) => people.length)
  const lists = teacher
    ? [
        { title: 'You are the class teacher', rows: sections.filter((row) => row.is_class_teacher) },
        { title: 'You also teach', rows: sections.filter((row) => !row.is_class_teacher) },
      ].filter(({ rows }) => rows.length)
    : [{ title: null, rows: sections }]

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-8 pb-6">
        <div>
          <h1 className="text-3xl font-bold">Attendance</h1>
          <p className="text-muted-foreground">{day === today() ? 'Today, ' : ''}{formatDate(day)}</p>
          <Link href="/holidays" className="text-primary underline underline-offset-4">Holidays</Link>
        </div>
        <DayForm day={day} />
      </div>
      {settings?.data?.whatsapp_enabled && settings.data.whatsapp_error && (
        <p className="mb-6 border-l-4 border-closed bg-card px-4 py-3">WhatsApp messages are not going out. {settings.data.whatsapp_error} <Link href="/attendance/messages" className="font-semibold text-primary underline underline-offset-4">Open WhatsApp messages</Link></p>
      )}

      {sections.length ? (
        <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_20rem]">
          <div className="space-y-8">
            <p role="status" className={closed ? 'text-lg font-semibold break-words' : waiting ? 'text-lg font-semibold text-wait' : 'text-lg font-semibold text-open'}>
              {closed ? `Holiday: ${holiday.name}. No attendance is needed.` : waiting ? (waiting === 1 ? '1 section not marked yet' : `${waiting} sections not marked yet`) : 'Every section is marked'}
            </p>
            {lists.map(({ title, rows }) => (
              <section key={title} aria-label={title ?? 'Sections'}>
                {title && <h2 className="mb-3 text-xl font-bold">{title}</h2>}
                <ul className="divide-y rounded-lg border bg-card">
                  {rows.map((row) => (
                    <li key={row.section_id}>
                      <Link href={`/attendance/${row.section_id}?date=${day}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[9rem_1fr] sm:items-baseline">
                        <span className="text-lg font-semibold break-words">{row.class_name} {row.section_name}</span>
                        <span>
                          {taken(row)
                            ? describeCounts({ Present: row.present, Absent: row.absent, Late: row.late, Excused: row.excused })
                            : <span className={closed ? 'text-muted-foreground' : 'text-wait'}>{closed ? 'Holiday' : 'Not marked'}</span>}
                          {!teacher && <span className="block text-muted-foreground">{row.class_teacher ?? 'No class teacher'}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {Boolean(unplaced?.count) && (
              <p>
                {unplaced!.count === 1 ? '1 student has' : `${unplaced!.count} students have`} no section, so nobody can mark them.{' '}
                <Link href="/admin/students?place=%7Cnone" className="text-primary underline underline-offset-4">Choose their sections</Link>
              </p>
            )}
          </div>
          <section aria-labelledby="absent">
            <h2 id="absent" className="mb-3 text-xl font-bold">Absent</h2>
            {groups.length ? groups.map(({ row, people }) => (
              <div key={row.section_id} className="mb-5">
                <h3 className="font-semibold">{row.class_name} {row.section_name}</h3>
                <ul>
                  {people.map((person) => (
                    <li key={person.id} className="border-t py-2 break-words">
                      {person.full_name}
                      <span className="block text-muted-foreground">
                        {person.guardian_name}{person.guardian_name && ' '}
                        {person.guardian_phone
                          ? <a href={`tel:${person.guardian_phone.replace(/[^\d+]/g, '')}`} className="whitespace-nowrap text-primary underline underline-offset-4">{person.guardian_phone}</a>
                          : 'No phone number'}
                      </span>
                      {messages.has(person.id) && <span className={messages.get(person.id)!.status === 'Failed' ? 'block text-destructive' : 'block text-muted-foreground'}>{describeMessage(messages.get(person.id)!)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )) : <p className="text-muted-foreground">{waiting === sections.length ? 'Names appear here as sections are marked.' : 'Nobody so far.'}</p>}
            {(absent.count ?? 0) > MOST_ABSENT && <p>Only the first {MOST_ABSENT} of {absent.count} are listed.</p>}
            {!teacher && <p className="mt-4"><Link href="/attendance/messages" className="text-primary underline underline-offset-4">WhatsApp messages</Link></p>}
          </section>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {teacher
            ? 'You have no students yet. Ask the super admin to make you a class teacher or give you a subject.'
            : 'No section has students yet. Add sections under Classes, then students.'}
        </p>
      )}
    </main>
  )
}

const taken = (row: Overview) => row.present + row.absent + row.late + row.excused > 0
