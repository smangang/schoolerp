import { DAYS, shortTime, weekday, withBreaks, type NamedLesson, type Period } from '@/lib/timetable'
import { today } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** A table on wide screens and paper, and a list of each day on phones, starting with today. */
export function WeekView({ periods, lessons, show }: { periods: Period[]; lessons: NamedLesson[]; show: 'teacher' | 'section' }) {
  const at = (day: number, period: number) => lessons.find((lesson) => lesson.day === day && lesson.period === period)
  const now = weekday(today())
  const days = DAYS.map((name, i) => ({ name, number: i + 1 }))
  const fromToday = [...days.slice(now - 1), ...days.slice(0, now - 1)]
  const describe = (lesson: NamedLesson) => (
    <>
      <span className="block font-semibold break-words">{show === 'teacher' ? lesson.subject : lesson.section}</span>
      <span className="block text-muted-foreground">{show === 'teacher' ? lesson.teacher : lesson.subject}{lesson.room && `, ${lesson.room}`}</span>
      {show === 'teacher' && lesson.teacher_left && <span className="block text-wait print:hidden">Needs a new teacher</span>}
    </>
  )
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border bg-card md:block print:block print:overflow-visible print:rounded-none">
        <table className="w-full table-fixed border-collapse text-base print:text-[9pt]">
          <thead>
            <tr className="border-b">
              <th scope="col" className="w-24 px-3 py-2 text-left">Period</th>
              {days.map(({ name, number }) => <th key={name} scope="col" className={cn('border-l px-2 py-2 text-left', number === now && 'bg-muted print:bg-transparent')}>{name}</th>)}
            </tr>
          </thead>
          <tbody>
            {withBreaks(periods).map((row) => 'period' in row ? (
              <tr key={row.period.period_no} className="border-b last:border-b-0">
                <th scope="row" className="px-3 py-2 text-left align-top">{row.period.period_no}<span className="block text-sm font-normal print:text-[8pt] whitespace-nowrap text-muted-foreground">{shortTime(row.period.start_time)} to {shortTime(row.period.end_time)}</span></th>
                {days.map(({ name, number }) => {
                  const lesson = at(number, row.period.period_no)
                  return <td key={name} className={cn('border-l px-2 py-2 align-top leading-snug', number === now && 'bg-muted print:bg-transparent')}>{lesson && describe(lesson)}</td>
                })}
              </tr>
            ) : (
              <tr key={row.from} className="border-b"><td colSpan={7} className="px-3 py-1 text-muted-foreground">Break, {shortTime(row.from)} to {shortTime(row.to)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-6 md:hidden print:hidden">
        {fromToday.map(({ name, number }) => {
          const list = periods.flatMap((period) => at(number, period.period_no) ? [{ period, lesson: at(number, period.period_no)! }] : [])
          return (
            <section key={name} aria-label={name}>
              <h2 className="mb-2 text-xl font-bold">{name}{number === now && ', today'}</h2>
              {list.length ? (
                <ul className="divide-y rounded-lg border bg-card">
                  {list.map(({ period, lesson }) => (
                    <li key={period.period_no} className="grid grid-cols-[6.5rem_1fr] gap-3 px-4 py-2.5 leading-snug">
                      <span className="tabular-nums">{shortTime(period.start_time)} to {shortTime(period.end_time)}<span className="block text-muted-foreground">Period {period.period_no}</span></span>
                      <span className="min-w-0">{describe(lesson)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-muted-foreground">No lessons</p>}
            </section>
          )
        })}
      </div>
    </>
  )
}
