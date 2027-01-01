import type { Metadata } from 'next'
import Link from 'next/link'
import { getYearAttendance } from '@/app/admin/students/[id]/attendance-summary'
import { ChartCard, ChartGrid, Tiles } from '@/components/charts'
import { attended, ATTENDANCE_LABEL, type AttendanceStatus } from '@/lib/attendance'
import { share, type Chart } from '@/lib/charts'
import { formatDate, today } from '@/lib/dates'
import { clock, outcome, paperName, percent } from '@/lib/exams'
import { money, sum } from '@/lib/fees'
import { getHolidays } from '@/lib/holiday-data'
import { comingHolidays, holidayDays, holidayOn } from '@/lib/holidays'
import { dueLabel } from '@/lib/homework'
import { shortMonth, statusChart } from '@/lib/reports'
import { getSession } from '@/lib/session'
import { STUDENT_STATUS_LABEL } from '@/lib/students'
import { className, getBilled, getChild, getChildExams, getChildResult, getMeetings, getRemarks, getUnpaid } from '../data'
import { getRanks, rankText } from '@/app/admin/students/[id]/ranks-data'
import { getChildHomework } from '../homework-list'
import { getChildQuizzes } from '../quiz-data'

export const metadata: Metadata = { title: 'Overview' }
const SHOWN = 4
/** Exams in the chart of how results went. */
const EXAMS = 5

const TODAY: Record<AttendanceStatus, string> = { Present: 'At school today', Absent: 'Absent today', Late: 'Came late today', Excused: 'On leave today' }

function Part({ title, href, more, children }: { title: string; href: string; more: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-5">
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
  const [year, bills, exams, homework, quizzes, remarks, meetings, holidays, ranks, billed] = await Promise.all([
    getYearAttendance(child.id), parent ? getUnpaid(child.id) : [], getChildExams(child.id), here ? getChildHomework(child, { size: SHOWN }) : null, here ? getChildQuizzes(child) : null, getRemarks(child.id), parent ? getMeetings(child.id) : [], getHolidays(), getRanks(child.id), parent ? getBilled(child.id) : null,
  ])
  const latest = exams[0]
  const results = await Promise.all(exams.slice(0, EXAMS).map(({ id }) => getChildResult(id, child.id)))
  const result = results[0]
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
  const owed = sum(bills.map(({ balance }) => balance))
  const score = result && !result.student.missing ? percent(result.student.total, result.student.maximum) : null
  const months = [...new Set(year.days.map(({ date }) => date.slice(0, 7)))].sort()
  const days = (status: AttendanceStatus) => year.days.filter((day) => day.status === status).length
  // Oldest first, and only exams with every mark in.
  const course = exams.slice(0, EXAMS).flatMap((exam, i) => {
    const student = results[i]?.student, value = student && !student.missing ? percent(student.total, student.maximum) : null
    return value === null ? [] : [{ name: exam.term ? `${exam.name}, ${exam.term}` : exam.name, value }]
  }).reverse()
  const subjects = result?.papers.flatMap((paper) => {
    const given = result.student.marks[paper.subject_id]
    return given && given.status !== 'Exempt' ? [{ name: paperName(paper), value: share(given.marks ?? 0, paper.max_marks) }] : []
  }) ?? []
  const charts: Chart[] = [
    ...(total.days ? [
      { ...statusChart({ present: days('Present'), late: days('Late'), absent: days('Absent'), excused: days('Excused') }, 'Days at school'), note: year.period },
      ...(months.length > 1 ? [{ kind: 'columns', title: 'Attendance by month', note: year.period, unit: 'percent', labels: months.map(shortMonth), series: [{ name: 'At school', tone: 'main', values: months.map((month) => attended(year.days.filter(({ date }) => date.startsWith(month)).map(({ status }) => status)).percent) }] } satisfies Chart] : []),
    ] : []),
    ...(subjects.length ? [{ kind: 'bars', title: `${latest.name}: marks by subject`, note: latest.term, unit: 'percent', most: 100, rows: subjects } satisfies Chart] : []),
    ...(course.length > 1 ? [{ kind: 'bars', title: 'Result of each exam', unit: 'percent', most: 100, rows: course } satisfies Chart] : []),
    ...(billed && billed.length ? [{ kind: 'donut', title: 'Fees', note: 'All bills of the last 12 months, after discounts', unit: 'money', parts: [
      { name: 'Paid', value: sum(billed.map(({ amount_paid }) => amount_paid)), tone: 'open' }, { name: 'To pay', value: sum(billed.filter(({ due_date }) => due_date >= now).map(({ balance }) => balance)), tone: 'wait' },
      { name: 'Overdue', value: sum(billed.filter(({ due_date }) => due_date < now).map(({ balance }) => balance)), tone: 'closed' }] } satisfies Chart] : []),
  ]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-6">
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
      <div className="my-4">
        <Tiles tiles={[
          { label: 'Attendance', value: total.days ? `${total.percent}%` : '–', note: total.days ? `${total.came} of ${total.days} days${away ? `. ${ATTENDANCE_LABEL[away.status].label} on ${formatDate(away.date)}` : ''}` : 'Not marked yet', href: `${base}/attendance` },
          { label: 'Latest result', value: result ? (score === null ? outcome(result.student) : `${score}%`) : '–', note: result ? `${latest.name}${score === null ? '' : `: ${outcome(result.student)}`}` : 'No results yet', href: `${base}/results` },
          ...(parent ? [{ label: 'Fees to pay', value: money(owed), note: overdue > 0 ? `${money(overdue)} overdue` : owed ? 'Nothing overdue' : 'Nothing to pay', href: `${base}/fees`, ...(overdue > 0 ? { tone: 'closed' as const } : {}) }] : []),
          ...(homework ? [{ label: 'Homework due', value: String(homework.count), note: homework.rows[0] ? `Next: ${dueLabel(homework.rows[0].due_date, now)}` : 'Nothing is due', href: `${base}/homework` }] : []),
          ...(!parent && quizzes ? [{ label: 'New quizzes', value: String(untried.length), note: untried.length ? 'Not tried yet' : 'No new ones to try', href: `${base}/quizzes` }] : []),
        ]} />
      </div>
      {charts.length > 0 && <section aria-label="Charts" className="mb-6"><ChartGrid>{charts.map((chart) => <ChartCard key={chart.title} chart={chart} />)}</ChartGrid></section>}
      <div className="grid gap-x-14 md:grid-cols-2">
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
        {soon.length > 0 && (
          <Part title="Holidays" href={`${base}/holidays`} more="See all holidays">
            <ul className="mt-1">{soon.map((row) => <li key={row.id} className="flex flex-wrap justify-between gap-x-6 py-1"><span className="min-w-0 break-words">{row.name}</span><span className="text-muted-foreground">{holidayDays(row)}</span></li>)}</ul>
          </Part>
        )}
        {remarks.length > 0 && (
          <Part title="Teachers’ remarks" href={`${base}/remarks`} more={remarks.length > 1 ? `See all ${remarks.length}` : 'Open remarks'}>
            <p className="line-clamp-3 break-words">{remarks[0].body}</p>
            <p className="text-muted-foreground">{remarks[0].author}, {formatDate(remarks[0].created_at)}</p>
          </Part>
        )}
        {ranks.some(({ rank }) => rank) && <Part title="Ranks" href={`${base}/results`} more="Open results">
          {ranks.filter(({ rank }) => rank).map((row) => <p key={row.year} className="text-muted-foreground">{row.year}: {rankText(row)}</p>)}
        </Part>}
      </div>
    </main>
  )
}
