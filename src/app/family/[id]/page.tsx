import type { Metadata } from 'next'
import Link from 'next/link'
import { getYearAttendance } from '@/app/admin/students/[id]/attendance-summary'
import { attended, ATTENDANCE_LABEL, type AttendanceStatus } from '@/lib/attendance'
import { formatDate, today } from '@/lib/dates'
import { clock, outcome, paperName, percent } from '@/lib/exams'
import { money, sum } from '@/lib/fees'
import { getHolidays } from '@/lib/holiday-data'
import { comingHolidays, holidayDays, holidayOn } from '@/lib/holidays'
import { dueLabel } from '@/lib/homework'
import { getSession } from '@/lib/session'
import { STUDENT_STATUS_LABEL } from '@/lib/students'
import { className, getChild, getChildExams, getChildResult, getMeetings, getRemarks, getUnpaid } from '../data'
import { getRanks, rankText } from '@/app/admin/students/[id]/ranks-data'
import { getChildHomework } from '../homework-list'
import { getChildQuizzes } from '../quiz-data'

export const metadata: Metadata = { title: 'Overview' }
const SHOWN = 4

const TODAY: Record<AttendanceStatus, string> = { Present: 'At school today', Absent: 'Absent today', Late: 'Came late today', Excused: 'On leave today' }

function Part({ title, href, more, children }: { title: string; href: string; more: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-5 first:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="text-xl font-bold">{title}</h2>
        <Link href={href} className="text-primary underline underline-offset-4">{more}</Link>
      </div>
      {children}
    </section>
  )
}

export default async function ChildPage({ params }: { params: Promise<{ id: string }> }) {
  const child = await getChild((await params).id)
  const here = child.status === 'Active'
  // Fees are between the school and the parents.
  const parent = (await getSession())?.role === 'parent'
  const [year, bills, exams, homework, quizzes, remarks, meetings, holidays, ranks] = await Promise.all([
    getYearAttendance(child.id), parent ? getUnpaid(child.id) : [], getChildExams(child.id), here ? getChildHomework(child, { size: SHOWN }) : null, here ? getChildQuizzes(child) : null, getRemarks(child.id), parent ? getMeetings(child.id) : [], getHolidays(), getRanks(child.id),
  ])
  const latest = exams[0]
  const result = latest && (await getChildResult(latest.id, child.id))
  const now = today()
  const mark = year.days.find(({ date }) => date === now)?.status
  const holiday = holidayOn(holidays, now)
  const soon = here ? comingHolidays(holidays, now).slice(0, 2) : []
  const total = attended(year.days.map(({ status }) => status))
  const away = year.days.find(({ status, date }) => status !== 'Present' && date !== now)
  const overdue = sum(bills.filter(({ due_date }) => due_date < now).map(({ balance }) => balance))
  const untried = quizzes?.rows.filter(({ tries }) => !tries) ?? []
  const merit = ranks.find((row) => row.merit)
  const base = `/family/${child.id}`
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6 pb-16 sm:px-6">
      <div className="rounded-2xl bg-bar p-2 text-bar-foreground">
        <div className="flex items-center gap-5 rounded-xl border-2 border-bar-foreground p-4 sm:p-5">
          {child.photo_path && (
            // The path changes with every new photo, so the browser never shows an old one.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${base}/photo?v=${encodeURIComponent(child.photo_path)}`} alt="" className="aspect-[4/5] w-20 shrink-0 rounded-md object-cover sm:w-24" />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-bold break-words sm:text-3xl">{child.full_name}</h1>
            <p className="text-lg">{className(child)}</p>
            {merit && <p className="mt-2 inline-block rounded-md bg-signal px-3 py-1 font-semibold text-signal-foreground">Merit student {merit.year}{merit.rank && `, rank ${merit.rank}`}</p>}
            <p className="mt-2 text-lg font-bold">{here ? (mark ? TODAY[mark] : holiday ? `Holiday today: ${holiday.name}` : 'Not marked yet today') : STUDENT_STATUS_LABEL[child.status]}</p>
          </div>
        </div>
      </div>
      <div className="mt-3">
        {meetings.map((meeting) => {
          const booked = meeting.teachers.filter((teacher) => teacher.booked).sort((a, b) => a.booked!.localeCompare(b.booked!))
          return (
            <Part key={meeting.id} title={meeting.title} href={`${base}/meetings`} more={meeting.open && !booked.length ? 'Book a time' : 'Open times'}>
              <p>{formatDate(meeting.held_on)}, {clock(meeting.starts)} to {clock(meeting.ends)}</p>
              {booked.length > 0 && <p className="font-semibold break-words">{booked.map(({ booked, full_name }) => `${clock(booked!)} ${full_name}`).join(', ')}</p>}
            </Part>
          )
        })}
        {homework && (
          <Part title="Homework" href={`${base}/homework`} more={homework.count > homework.rows.length ? `See all ${homework.count}` : 'Open homework'}>
            {homework.rows.length ? (
              <ul className="mt-1">
                {homework.rows.map((row) => <li key={row.id} className="flex flex-wrap justify-between gap-x-6 py-1"><span className="min-w-0 break-words"><strong>{paperName(row.subjects)}</strong>: {row.title}</span><span className="text-muted-foreground">{dueLabel(row.due_date, now)}</span></li>)}
              </ul>
            ) : <p>Nothing is due.</p>}
          </Part>
        )}
        {quizzes && quizzes.count > 0 && (
          <Part title="Practice quizzes" href={`${base}/quizzes`} more="Open quizzes">
            {untried.length ? (
              <ul className="mt-1">
                {untried.slice(0, SHOWN).map((row) => <li key={row.id} className="flex flex-wrap justify-between gap-x-6 py-1"><span className="min-w-0 break-words"><strong>{paperName(row.subjects)}</strong>: {row.title}</span><span className="text-muted-foreground">Not tried yet</span></li>)}
              </ul>
            ) : <p>No new ones to try.</p>}
          </Part>
        )}
        <Part title="Attendance" href={`${base}/attendance`} more="See each day">
          <p>{total.days ? `${total.percent}%, ${total.came} of ${total.days} days` : 'Not marked yet'}</p>
          {away && <p className="text-muted-foreground">{ATTENDANCE_LABEL[away.status].label} on {formatDate(away.date)}</p>}
        </Part>
        {soon.length > 0 && (
          <Part title="Holidays" href={`${base}/holidays`} more="See all holidays">
            <ul className="mt-1">{soon.map((row) => <li key={row.id} className="flex flex-wrap justify-between gap-x-6 py-1"><span className="min-w-0 break-words">{row.name}</span><span className="text-muted-foreground">{holidayDays(row)}</span></li>)}</ul>
          </Part>
        )}
        {parent && <Part title="Fees" href={`${base}/fees`} more={bills.length ? 'See what is due' : 'See receipts'}>
          <p>{bills.length ? `${money(sum(bills.map(({ balance }) => balance)))} to pay` : 'Nothing to pay'}{overdue > 0 && <span className="font-semibold text-destructive">, {money(overdue)} overdue</span>}</p>
        </Part>}
        {remarks.length > 0 && (
          <Part title="Teachers’ remarks" href={`${base}/remarks`} more={remarks.length > 1 ? `See all ${remarks.length}` : 'Open remarks'}>
            <p className="line-clamp-3 break-words">{remarks[0].body}</p>
            <p className="text-muted-foreground">{remarks[0].author}, {formatDate(remarks[0].created_at)}</p>
          </Part>
        )}
        <Part title="Results" href={`${base}/results`} more="Open results">
          {result ? <p>{latest.name}: {outcome(result.student)}{!result.student.missing && result.student.maximum > 0 && `, ${percent(result.student.total, result.student.maximum)}%`}</p> : <p>No results yet</p>}
          {ranks.filter(({ rank }) => rank).map((row) => <p key={row.year} className="text-muted-foreground">{row.year}: {rankText(row)}</p>)}
        </Part>
      </div>
    </main>
  )
}
