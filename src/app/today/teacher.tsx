import Link from 'next/link'
import { getProgress } from '@/app/exams/data'
import { getAttendance, getExamAverages } from '@/app/reports/data'
import { ChartCard, ChartGrid, Tiles } from '@/components/charts'
import { isSunday } from '@/lib/attendance'
import { clock } from '@/lib/exams'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { addDays } from '@/lib/homework'
import { addCounts, attendanceChart, examChart, inSchool, sectionsChart, statusChart, subjectsChart } from '@/lib/reports'
import { createClient } from '@/lib/supabase/server'
import { count, type Register } from '@/lib/today'
import { ComingDays, getComing, LINK, Page, Part, Waiting, type Task } from './parts'

interface Lesson { day: number; period: number; section: string; subject: string; room: string | null }
interface Cover { day: string; period: number; section: string; subject: string; room: string | null; absent: string }
/** Exams whose marks are still open. Older ones are forgotten, not waiting. */
const MOST_EXAMS = 3

export async function TeacherDashboard({ now, me }: { now: string; me: string }) {
  const supabase = await createClient()
  const [registers, week, covers, periods, open, homework, attendance, exams, coming, holidays] = await Promise.all([
    supabase.rpc('attendance_overview', { day: now }), supabase.rpc('timetable_week', { target_section: null, target_teacher: me }), supabase.rpc('my_covers'),
    supabase.from('periods').select('period_no, start_time, end_time').returns<{ period_no: number; start_time: string; end_time: string }[]>(),
    supabase.from('exams').select('id, name, exam_papers(subject_id, paper_date)').eq('results_published', false).order('created_at', { ascending: false }).limit(MOST_EXAMS).returns<{ id: string; name: string; exam_papers: { subject_id: string; paper_date: string | null }[] }[]>(),
    supabase.from('homework').select('id', { count: 'exact', head: true }).eq('teacher_id', me).gte('due_date', now),
    getAttendance({ from: addDays(now, -30), to: now }), getExamAverages({ from: addDays(now, -365), to: now }, 1), getComing(now), getHolidays(),
  ])
  const error = [registers, week, covers, periods, open, homework].find((result) => result.error)?.error
  if (error) throw new Error(`Reading the dashboard failed: ${error.message}`)

  const holiday = holidayOn(holidays, now), closed = holiday ? `Holiday: ${holiday.name}` : isSunday(now) ? 'It is Sunday' : null
  const weekday = new Date(`${now}T00:00:00Z`).getUTCDay() || 7
  const times = new Map(periods.data!.map((row) => [row.period_no, row]))
  const lessons = closed ? [] : [
    ...(week.data as Lesson[]).filter(({ day }) => day === weekday).map((row) => ({ ...row, absent: null })),
    ...(covers.data as Cover[]).filter(({ day }) => day === now),
  ].sort((a, b) => a.period - b.period)

  const own = (registers.data as (Register & { is_class_teacher: boolean })[]).filter((row) => row.is_class_teacher && row.students)
  const unmarked = closed ? [] : own.filter((row) => !(row.present + row.absent + row.late + row.excused))
  const progress = await Promise.all(open.data!.map(({ id }) => getProgress(id)))
  const tasks: Task[] = unmarked.map((row) => ({ text: `Attendance of ${row.class_name} ${row.section_name} is not marked`, href: `/attendance/${row.section_id}?date=${now}`, link: 'Mark it now' }))
  let papers = 0
  open.data!.forEach(({ id, name, exam_papers }, i) => {
    // Nobody has marks to enter before the paper is written.
    const written = new Set(exam_papers.filter(({ paper_date }) => !paper_date || paper_date <= now).map(({ subject_id }) => subject_id))
    const lacking = progress[i].reduce((all, section) => all + section.papers.filter((paper) => paper.can_enter && paper.missing && written.has(paper.subject_id)).length, 0)
    papers += lacking
    if (lacking) tasks.push({ text: `${name}: ${count(lacking, 'paper')} ${lacking === 1 ? 'needs' : 'need'} marks`, href: `/exams/${id}`, link: 'Enter marks' })
  })
  const month = addCounts(attendance.days), exam = exams[0]

  return (
    <Page now={now}>
      <Tiles tiles={[
        { label: 'Lessons today', value: String(lessons.length), note: closed ?? (lessons.length ? `First one: ${lessons[0].section}` : 'None in the timetable'), href: '/timetable' },
        { label: 'In school', value: inSchool(month) === null ? '–' : `${inSchool(month)}%`, note: 'Your sections, last 30 days', href: '/attendance' },
        { label: 'Papers to mark', value: String(papers), note: papers ? 'Marks are missing' : 'All marks are in', href: '/exams', ...(papers ? { tone: 'wait' as const } : {}) },
        { label: 'Homework running', value: String(homework.count ?? 0), note: 'Given by you and not due yet', href: '/homework' },
      ]} />
      <Waiting tasks={tasks} />
      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-2">
        <Part id="lessons" title="Today’s lessons">
          {lessons.length ? (
            <ol className="divide-y border-y">
              {lessons.map(({ period, section, subject, room, absent }) => {
                const time = times.get(period)
                return (
                  <li key={`${period}${section}${absent}`} className="grid grid-cols-[7rem_1fr] gap-3 py-2">
                    <span className="text-muted-foreground">{time ? clock(time.start_time) : `Period ${period}`}</span>
                    <span className="min-w-0 break-words"><strong>{section}</strong>, {subject}{room && `, room ${room}`}{absent && <span className="block text-wait">In place of {absent}</span>}</span>
                  </li>
                )
              })}
            </ol>
          ) : <p>{closed ? `${closed}.` : 'You have no lessons today.'}</p>}
          <p className="mt-3"><Link href="/timetable" className={LINK}>Open Timetable</Link></p>
        </Part>
        <ComingDays coming={coming} now={now} />
      </div>
      <Part id="charts" title="Your classes">
        <ChartGrid>
          <ChartCard chart={{ ...attendanceChart(attendance.days), note: 'In the last 30 days' }} none="No attendance was marked in the last 30 days." />
          {attendance.sections.length > 1 ? <ChartCard chart={{ ...sectionsChart(attendance.sections), note: 'In the last 30 days' }} /> : <ChartCard chart={{ ...statusChart(month), note: 'Marks given in the last 30 days' }} none="No attendance was marked in the last 30 days." />}
          {exam ? <><ChartCard chart={subjectsChart(exam)} href={`/exams/${exam.id}`} more="Open exam" /><ChartCard chart={examChart(exam)} /></>
            : <ChartCard chart={{ kind: 'bars', title: 'Exam averages', unit: 'percent', rows: [] }} none="They appear when the results of an exam are published." />}
        </ChartGrid>
      </Part>
    </Page>
  )
}
