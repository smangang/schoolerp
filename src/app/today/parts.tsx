import Link from 'next/link'
import { formatDate } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { comingHolidays } from '@/lib/holidays'
import { addDays } from '@/lib/homework'
import { createClient } from '@/lib/supabase/server'
import { dayLabel, DAYS_AHEAD, examsAhead, type Coming } from '@/lib/today'

export const LINK = 'text-primary underline underline-offset-4'

export function Page({ now, children }: { now: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 pt-8 pb-16 sm:px-6">
      <div><h1 className="text-3xl font-bold">Dashboard</h1><p className="text-muted-foreground">{formatDate(now)}</p></div>
      {children}
    </main>
  )
}

export function Part({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section aria-labelledby={id}><h2 id={id} className="mb-3 text-xl font-bold">{title}</h2>{children}</section>
}

export interface Task { text: string; href: string; link: string }

export function Waiting({ tasks, none = 'Nothing is waiting.' }: { tasks: Task[]; none?: string }) {
  return (
    <Part id="waiting" title="Waiting for you">
      {tasks.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {tasks.map(({ text, href, link }) => (
            <li key={`${href} ${text}`} className="flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3"><span className="min-w-0 font-semibold break-words">{text}</span><Link href={href} className={LINK}>{link}</Link></li>
          ))}
        </ul>
      ) : <p className="text-open">{none}</p>}
    </Part>
  )
}

/** Holidays, exams and meetings. Row-level security leaves out the meetings that are not this person's. */
export async function getComing(now: string): Promise<Coming[]> {
  const supabase = await createClient(), until = addDays(now, DAYS_AHEAD)
  const [papers, meetings, holidays] = await Promise.all([
    supabase.from('exam_papers').select('paper_date, exams!inner(id, name)').gte('paper_date', now).lte('paper_date', until).order('paper_date').returns<{ paper_date: string; exams: { id: string; name: string } }[]>(),
    supabase.from('meetings').select('id, title, held_on').gte('held_on', now).lte('held_on', until).returns<{ id: string; title: string; held_on: string }[]>(),
    getHolidays(),
  ])
  const error = papers.error ?? meetings.error
  if (error) throw new Error(`Reading the coming days failed: ${error.message}`)
  return [
    ...comingHolidays(holidays, now).filter(({ starts }) => starts <= until).map(({ name, starts, ends }) => ({ day: starts > now ? starts : now, text: `${name}, holiday${starts === ends ? '' : ` until ${formatDate(ends)}`}`, href: '/holidays' })),
    ...examsAhead(papers.data!), ...meetings.data!.map(({ id, title, held_on }) => ({ day: held_on, text: title, href: `/meetings/${id}` }))]
    .sort((a, b) => a.day.localeCompare(b.day) || a.text.localeCompare(b.text))
}

export function ComingDays({ coming, now }: { coming: Coming[]; now: string }) {
  return (
    <Part id="coming" title={`Next ${DAYS_AHEAD} days`}>
      {coming.length ? (
        <ul className="divide-y border-y">
          {coming.map(({ day, text, href }) => (
            <li key={`${day} ${text}`} className="grid grid-cols-[7rem_1fr] gap-3 py-2"><span className="text-muted-foreground">{dayLabel(day, now)}</span><Link href={href} className={`min-w-0 break-words ${LINK}`}>{text}</Link></li>
          ))}
        </ul>
      ) : <p>No holidays, exams or parent-teacher meetings.</p>}
    </Part>
  )
}
