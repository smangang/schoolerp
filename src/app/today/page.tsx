import type { Metadata } from 'next'
import Link from 'next/link'
import { isSunday } from '@/lib/attendance'
import { formatDate, today } from '@/lib/dates'
import { getDemoState } from '@/lib/demo-data'
import { balance } from '@/lib/expenses'
import { money, sum } from '@/lib/fees'
import { getHolidays } from '@/lib/holiday-data'
import { comingHolidays, holidayOn } from '@/lib/holidays'
import { addDays } from '@/lib/homework'
import { KIND_LABEL, type LeaveKind } from '@/lib/leave'
import { createClient } from '@/lib/supabase/server'
import { addRegisters, count, dayLabel, DAYS_AHEAD, examsAhead, type Coming, type Register } from '@/lib/today'

export const metadata: Metadata = { title: 'Today' }
/** Sections named before the rest become a number. */
const MOST_NAMED = 12
const LINK = 'text-primary underline underline-offset-4'

interface Away { id: string; kind: LeaveKind; ends: string; half_day: boolean; staff: { full_name: string } }

/** What the principal wants to know in the morning. Every figure leads to the screen it comes from. */
export default async function TodayPage() {
  const now = today(), until = addDays(now, DAYS_AHEAD)
  const supabase = await createClient()
  const number = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true })
  const [registers, away, pending, uncovered, applications, refunds, settings, taken, spent, month, owed, papers, meetings, holidays, demo] = await Promise.all([
    supabase.rpc('attendance_overview', { day: now }),
    supabase.from('staff_leave').select('id, kind, ends, half_day, staff:profiles!staff_leave_staff_id_fkey(full_name)').eq('status', 'Approved').lte('starts', now).gte('ends', now).order('ends').returns<Away[]>(),
    number('staff_leave').eq('status', 'Pending'),
    supabase.rpc('uncovered_lessons'),
    number('admissions').eq('status', 'Inquiry'),
    number('online_payment_list').gt('to_refund', 0),
    supabase.from('system_settings').select('whatsapp_enabled, whatsapp_error').maybeSingle<{ whatsapp_enabled: boolean; whatsapp_error: string | null }>(),
    supabase.rpc('fee_collection', { from_day: now, to_day: now }),
    supabase.rpc('expense_list', { from_day: now, to_day: now }),
    supabase.rpc('money_by_month', { from_day: now, to_day: now }).single<{ fees: number; spent: number }>(),
    supabase.rpc('fee_totals').single<{ balance: number; overdue: number; students: number }>(),
    supabase.from('exam_papers').select('paper_date, exams!inner(id, name)').gte('paper_date', now).lte('paper_date', until).order('paper_date').returns<{ paper_date: string; exams: { id: string; name: string } }[]>(),
    supabase.from('meetings').select('id, title, held_on').gte('held_on', now).lte('held_on', until).returns<{ id: string; title: string; held_on: string }[]>(),
    getHolidays(),
    getDemoState(),
  ])
  const error = [registers, away, pending, uncovered, applications, refunds, settings, taken, spent, month, owed, papers, meetings].find((result) => result.error)?.error
  if (error) throw new Error(`Reading the summary failed: ${error.message}`)

  const waiting: { text: string; href: string; link: string }[] = []
  const wait = (n: number | null, text: (n: number) => string, href: string, link: string) => { if (n) waiting.push({ text: text(n), href, link }) }
  wait(uncovered.data, (n) => `${count(n, 'lesson')} today ${n === 1 ? 'has' : 'have'} no teacher`, '/timetable/cover', 'Choose substitutes')
  wait(pending.count, (n) => `${count(n, 'leave request')} to decide`, '/leave', 'Open Leave')
  wait(applications.count, (n) => `${count(n, 'new admission application')}`, '/admin/admissions?status=Inquiry', 'Open Admissions')
  wait(refunds.count, (n) => `${count(n, 'online payment')} with money to give back`, '/fees/online', 'Open Online payments')
  if (settings.data?.whatsapp_enabled && settings.data.whatsapp_error) waiting.push({ text: 'WhatsApp messages are not going out', href: '/attendance/messages', link: 'See why' })

  const day = addRegisters(registers.data as Register[])
  const sums = {
    fees: sum((taken.data as { receipts: { total: number; cancelled: boolean }[] }).receipts.filter(({ cancelled }) => !cancelled).map(({ total }) => total)),
    spent: sum((spent.data as { amount: number; removed: boolean }[]).filter(({ removed }) => !removed).map(({ amount }) => amount)),
  }
  const days = `from=${now}&to=${now}`, monthDays = `from=${now.slice(0, 7)}-01&to=${now}`
  const holiday = holidayOn(holidays, now)
  const coming: Coming[] = [
    ...comingHolidays(holidays, now).filter(({ starts }) => starts <= until).map(({ name, starts, ends }) => ({ day: starts > now ? starts : now, text: `${name}, holiday${starts === ends ? '' : ` until ${formatDate(ends)}`}`, href: '/holidays' })),
    ...examsAhead(papers.data!), ...meetings.data!.map(({ id, title, held_on }) => ({ day: held_on, text: title, href: `/meetings/${id}` }))]
    .sort((a, b) => a.day.localeCompare(b.day) || a.text.localeCompare(b.text))

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Today</h1>
      <p className="mb-6 text-muted-foreground">{formatDate(now)}</p>
      {demo.loaded_at && <p className="mb-8 border-l-4 border-wait bg-card px-4 py-3">These figures include demo data. <Link href="/admin/settings/demo" className={LINK}>Open Demo data</Link></p>}

      <section aria-labelledby="waiting" className="mb-10">
        <h2 id="waiting" className="mb-3 text-xl font-bold">Waiting for you</h2>
        {waiting.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {waiting.map(({ text, href, link }) => (
              <li key={href} className="flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3"><span className="font-semibold">{text}</span><Link href={href} className={LINK}>{link}</Link></li>
            ))}
          </ul>
        ) : <p className="text-open">Nothing is waiting.</p>}
      </section>

      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-2">
        <section aria-labelledby="students">
          <h2 id="students" className="mb-3 text-xl font-bold">Students</h2>
          {day.share === null ? <p>{holiday ? `Holiday: ${holiday.name}.` : isSunday(now) ? 'It is Sunday.' : 'Attendance has not been marked yet.'}</p> : (
            <>
              <p className="text-lg"><strong className="text-3xl">{day.share}%</strong> in school</p>
              <p className="mt-1">{day.absent} absent, {day.late} late, {day.excused} on leave, of {count(day.marked, 'student')} marked</p>
              {day.unmarked.length > 0 && (
                <p className="mt-3 text-wait">Not marked yet: {day.unmarked.slice(0, MOST_NAMED).map(({ class_name, section_name }) => `${class_name} ${section_name}`).join(', ')}{day.unmarked.length > MOST_NAMED && ` and ${day.unmarked.length - MOST_NAMED} more`}</p>
              )}
            </>
          )}
          <p className="mt-3"><Link href="/attendance" className={LINK}>Open Attendance</Link></p>
        </section>

        <section aria-labelledby="staff">
          <h2 id="staff" className="mb-3 text-xl font-bold">Staff on leave</h2>
          {away.data!.length ? (
            <ul className="divide-y border-y">
              {away.data!.map(({ id, kind, ends, half_day, staff }) => (
                <li key={id} className="py-2"><span className="font-semibold break-words">{staff.full_name}</span><span className="block text-muted-foreground">{KIND_LABEL[kind]}, {half_day ? 'half a day' : ends === now ? 'today' : `until ${formatDate(ends)}`}</span></li>
              ))}
            </ul>
          ) : <p>Nobody is on leave today.</p>}
          <p className="mt-3"><Link href="/leave" className={LINK}>Open Leave</Link></p>
        </section>

        <section aria-labelledby="money">
          <h2 id="money" className="mb-3 text-xl font-bold">Money</h2>
          <table className="w-full tabular-nums">
            <thead><tr className="border-b"><td /><th scope="col" className="py-2 pl-3 text-right">Today</th><th scope="col" className="py-2 pl-3 text-right">This month</th></tr></thead>
            <tbody>
              {([['Fees taken', '/fees/collection', 'fees'], ['Spent', '/fees/expenses', 'spent']] as const).map(([name, href, key]) => (
                <tr key={key} className="border-b">
                  <th scope="row" className="py-2 text-left font-normal">{name}</th>
                  <td className="py-2 pl-3 text-right whitespace-nowrap"><Link href={`${href}?${days}`} className={LINK}>{money(sums[key])}</Link></td>
                  <td className="py-2 pl-3 text-right whitespace-nowrap"><Link href={`${href}?${monthDays}`} className={LINK}>{money(month.data![key])}</Link></td>
                </tr>
              ))}
              <tr className="font-bold">
                <th scope="row" className="py-2 text-left">Left over</th>
                {[sums, month.data!].map((row, i) => { const left = sum([row.fees, -row.spent]); return <td key={i} className={`py-2 pl-3 text-right whitespace-nowrap ${left < 0 ? 'text-destructive' : ''}`}>{balance(left)}</td> })}
              </tr>
            </tbody>
          </table>
          <p className="mt-3">
            {owed.data!.students ? <>{money(owed.data!.balance)} owed by {count(owed.data!.students, 'student')}{owed.data!.overdue > 0 && <>, of which <Link href="/fees?show=overdue" className={LINK}>{money(owed.data!.overdue)} is overdue</Link></>}.</> : 'Nobody owes any fees.'}
          </p>
        </section>

        <section aria-labelledby="coming">
          <h2 id="coming" className="mb-3 text-xl font-bold">Next {DAYS_AHEAD} days</h2>
          {coming.length ? (
            <ul className="divide-y border-y">
              {coming.map(({ day, text, href }) => (
                <li key={`${day} ${text}`} className="grid grid-cols-[7rem_1fr] gap-3 py-2"><span className="text-muted-foreground">{dayLabel(day, now)}</span><Link href={href} className={`min-w-0 break-words ${LINK}`}>{text}</Link></li>
              ))}
            </ul>
          ) : <p>No holidays, exams or parent-teacher meetings.</p>}
        </section>
      </div>
      <p className="mt-12"><Link href="/admin/setup" className={LINK}>Setup checklist</Link></p>
    </main>
  )
}
