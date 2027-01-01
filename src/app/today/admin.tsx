import Link from 'next/link'
import { getAttendance, getDues, getExamAverages, getMoney, getStudentNumbers } from '@/app/reports/data'
import { getMonths } from '@/app/payroll/data'
import { ChartCard, ChartGrid, Tiles } from '@/components/charts'
import { isSunday } from '@/lib/attendance'
import { formatDate } from '@/lib/dates'
import { getDemoState } from '@/lib/demo-data'
import { monthsBack } from '@/lib/expenses'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { addDays } from '@/lib/homework'
import { monthName } from '@/lib/fees'
import { KIND_LABEL, type LeaveKind } from '@/lib/leave'
import { attendanceChart, classesChart, duesChart, examChart, moneyChart, spendingChart } from '@/lib/reports'
import { createClient } from '@/lib/supabase/server'
import { addRegisters, count, type Register } from '@/lib/today'
import { MONTHS, MONTHS_NOTE, moneyTiles } from './money'
import { ComingDays, getComing, LINK, Page, Part, Waiting, type Task } from './parts'

/** Sections named before the rest become a number. */
const MOST_NAMED = 12

interface Away { id: string; kind: LeaveKind; ends: string; half_day: boolean; staff: { full_name: string } }

/** What the principal wants to know in the morning, and how the school is doing. */
export async function AdminDashboard({ now }: { now: string }) {
  const supabase = await createClient()
  const number = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true })
  const [registers, away, pending, uncovered, applications, refunds, settings, recent, day, dues, attendance, students, exams, coming, holidays, demo, payroll] = await Promise.all([
    supabase.rpc('attendance_overview', { day: now }),
    supabase.from('staff_leave').select('id, kind, ends, half_day, staff:profiles!staff_leave_staff_id_fkey(full_name)').eq('status', 'Approved').lte('starts', now).gte('ends', now).order('ends').returns<Away[]>(),
    number('staff_leave').eq('status', 'Pending'),
    supabase.rpc('uncovered_lessons'),
    number('admissions').eq('status', 'Inquiry'),
    number('online_payment_list').gt('to_refund', 0),
    supabase.from('system_settings').select('whatsapp_enabled, whatsapp_error').maybeSingle<{ whatsapp_enabled: boolean; whatsapp_error: string | null }>(),
    getMoney({ from: monthsBack(MONTHS, now), to: now }), getMoney({ from: now, to: now }), getDues(),
    getAttendance({ from: addDays(now, -30), to: now }), getStudentNumbers({ from: now, to: now }), getExamAverages({ from: addDays(now, -365), to: now }, 1),
    getComing(now), getHolidays(), getDemoState(), getMonths(),
  ])
  const error = [registers, away, pending, uncovered, applications, refunds, settings].find((result) => result.error)?.error
  if (error) throw new Error(`Reading the dashboard failed: ${error.message}`)

  const register = addRegisters(registers.data as Register[]), holiday = holidayOn(holidays, now)
  const waiting: Task[] = []
  const wait = (n: number | null, text: (n: number) => string, href: string, link: string) => { if (n) waiting.push({ text: text(n), href, link }) }
  wait(uncovered.data, (n) => `${count(n, 'lesson')} today ${n === 1 ? 'has' : 'have'} no teacher`, '/timetable/cover', 'Choose substitutes')
  wait(pending.count, (n) => `${count(n, 'leave request')} to decide`, '/leave', 'Open Leave')
  for (const { month, status } of payroll) if (status === 'Submitted') waiting.push({ text: `Payroll of ${monthName(month.slice(0, 7))} to approve`, href: `/payroll/${month.slice(0, 7)}`, link: 'Open the payroll' })
  wait(applications.count, (n) => `${count(n, 'new admission application')}`, '/admin/admissions?status=Inquiry', 'Open Admissions')
  wait(refunds.count, (n) => `${count(n, 'online payment')} with money to give back`, '/fees/online', 'Open Online payments')
  if (settings.data?.whatsapp_enabled && settings.data.whatsapp_error) waiting.push({ text: 'WhatsApp messages are not going out', href: '/attendance/messages', link: 'See why' })
  if (register.marked && register.unmarked.length) {
    const names = register.unmarked.slice(0, MOST_NAMED).map(({ class_name, section_name }) => `${class_name} ${section_name}`).join(', ')
    waiting.push({ text: `Not marked yet: ${names}${register.unmarked.length > MOST_NAMED ? ` and ${register.unmarked.length - MOST_NAMED} more` : ''}`, href: '/attendance', link: 'Open Attendance' })
  }
  const closed = holiday ? `Holiday: ${holiday.name}` : isSunday(now) ? 'It is Sunday' : 'Not marked yet'

  return (
    <Page now={now}>
      {demo.loaded_at && <p className="border-l-4 border-wait bg-card px-4 py-3">These figures include demo data. <Link href="/admin/settings/demo" className={LINK}>Open Demo data</Link></p>}
      <Tiles tiles={[
        { label: 'In school today', value: register.share === null ? '–' : `${register.share}%`, note: register.share === null ? closed : `${register.absent} absent, ${register.late} late, ${register.excused} on leave, of ${count(register.marked, 'student')} marked`, href: '/attendance' },
        ...moneyTiles({ now, recent, day, dues }),
      ]} />
      <Waiting tasks={waiting} />
      <Part id="charts" title="How the school is doing">
        <ChartGrid>
          <ChartCard chart={moneyChart(recent.months)} href="/reports/money" more="Report" />
          <ChartCard chart={{ ...attendanceChart(attendance.days), note: 'In the last 30 days' }} href="/reports/attendance" more="Report" none="No attendance was marked in the last 30 days." />
          <ChartCard chart={{ ...spendingChart(recent.categories), note: MONTHS_NOTE }} href="/fees/expenses" more="Expenses" none="No expenses were entered." />
          <ChartCard chart={duesChart(dues.classes)} href="/reports/dues" more="Report" none="Nobody owes any fees." />
          <ChartCard chart={classesChart(students.classes)} href="/reports/students" more="Report" none="No students have been added." />
          {exams[0] ? <ChartCard chart={examChart(exams[0])} href="/reports/exams" more="Report" /> : <ChartCard chart={{ kind: 'bars', title: 'Exam averages', unit: 'percent', rows: [] }} none="They appear when the results of an exam are published." />}
        </ChartGrid>
      </Part>
      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-2">
        <ComingDays coming={coming} now={now} />
        <Part id="staff" title="Staff on leave">
          {away.data!.length ? (
            <ul className="divide-y border-y">
              {away.data!.map(({ id, kind, ends, half_day, staff }) => (
                <li key={id} className="py-2"><span className="font-semibold break-words">{staff.full_name}</span><span className="block text-muted-foreground">{KIND_LABEL[kind]}, {half_day ? 'half a day' : ends === now ? 'today' : `until ${formatDate(ends)}`}</span></li>
              ))}
            </ul>
          ) : <p>Nobody is on leave today.</p>}
          <p className="mt-3"><Link href="/leave" className={LINK}>Open Leave</Link></p>
        </Part>
      </div>
      <p><Link href="/admin/setup" className={LINK}>Setup checklist</Link></p>
    </Page>
  )
}
