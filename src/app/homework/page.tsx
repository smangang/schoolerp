import type { Metadata } from 'next'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { isUuid } from '@/lib/admission-form'
import { formatDate, today } from '@/lib/dates'
import { paperName } from '@/lib/exams'
import { addDays, dueLabel, fileLabels, NOTES_DAYS } from '@/lib/homework'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { HOMEWORK, whoFor, type Homework } from './data'

export const metadata: Metadata = { title: 'Homework' }
const PAGE = 30

type Query = Record<'show' | 'section' | 'page', string | string[] | undefined>

export default async function HomeworkPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const past = query.show === 'past'
  const page = typeof query.page === 'string' && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1
  const [session, supabase] = await Promise.all([getSession(), createClient()])
  const teacher = session!.role === 'teacher'
  const overview = await supabase.rpc('attendance_overview', { day: today() })
  if (overview.error) throw new Error(`Reading sections failed: ${overview.error.message}`)
  const sections = overview.data as { section_id: string; class_name: string; section_name: string }[]
  const section = typeof query.section === 'string' && isUuid(query.section) && sections.some(({ section_id }) => section_id === query.section) ? query.section : ''

  const now = today(), oldest = addDays(now, -NOTES_DAYS)
  let list = supabase.from('homework').select(HOMEWORK, { count: 'exact' })
    .or(past ? `due_date.lt.${now},and(due_date.is.null,assigned_on.lt.${oldest})` : `due_date.gte.${now},and(due_date.is.null,assigned_on.gte.${oldest})`)
  if (section) {
    const { data } = await supabase.from('sections').select('class_id').eq('id', section).single()
    list = list.or(`section_id.eq.${section},and(section_id.is.null,class_id.eq.${data!.class_id})`)
  }
  const { data, error, count } = await list
    .order(past ? 'assigned_on' : 'due_date', { ascending: !past, nullsFirst: false }).order('created_at', { ascending: false }).order('id')
    .range((page - 1) * PAGE, page * PAGE - 1).returns<Homework[]>()
  // PGRST103: a page after the last one.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading homework failed: ${error.message}`)
  const rows = data ?? []
  const href = (more: { show?: string; page?: number }) => {
    const params = new URLSearchParams()
    if (more.show ?? (past ? 'past' : '')) params.set('show', 'past')
    if (section) params.set('section', section)
    if (more.page && more.page > 1) params.set('page', String(more.page))
    return `/homework${params.size ? `?${params}` : ''}`
  }
  const tab = 'rounded-md px-4 py-2 font-semibold'

  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Homework</h1>
        {teacher ? <Link href="/homework/new" className={buttonVariants()}>Set homework</Link> : <Link href="/quizzes" className={buttonVariants({ variant: 'outline' })}>Practice quizzes</Link>}
      </div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Which homework" className="flex rounded-lg border bg-card p-1">
          <Link href={href({ show: '' })} aria-current={past ? undefined : 'page'} className={cn(tab, !past && 'bg-primary text-primary-foreground')}>Current</Link>
          <Link href={href({ show: 'past' })} aria-current={past ? 'page' : undefined} className={cn(tab, past && 'bg-primary text-primary-foreground')}>Past</Link>
        </nav>
        {sections.length > 1 && (
          <form className="flex items-center gap-2">
            {past && <input type="hidden" name="show" value="past" />}
            <label htmlFor="section" className="sr-only">Class</label>
            <Select key={section} id="section" name="section" defaultValue={section} className="w-44">
              <option value="">All classes</option>
              {sections.map((row) => <option key={row.section_id} value={row.section_id}>{row.class_name} {row.section_name}</option>)}
            </Select>
            <Button variant="outline">Show</Button>
          </form>
        )}
      </div>

      {rows.length ? (
        <ul className="space-y-4">
          {rows.map((row) => {
            const mine = row.teacher_id === session!.id
            return (
              <li key={row.id} className="rounded-lg border bg-card px-5 py-4">
                <p className="flex flex-wrap justify-between gap-x-6">
                  <span className="font-semibold">{whoFor(row)}, {paperName(row.subjects)}</span>
                  <span className={cn(row.due_date === now ? 'font-semibold text-wait' : 'text-muted-foreground')}>{dueLabel(row.due_date, now)}</span>
                </p>
                <h2 className="mt-1 text-xl font-bold break-words">{row.title}</h2>
                {row.description && <p className="mt-1 break-words whitespace-pre-line">{row.description}</p>}
                {row.attachment_paths.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {fileLabels(row.attachment_paths).map(({ name, label }) => <li key={name}><a href={`/homework/${row.id}/files/${name}`} target="_blank" className={buttonVariants({ variant: 'outline', size: 'sm' })}>{label}</a></li>)}
                  </ul>
                )}
                <p className="mt-3 text-muted-foreground">
                  Set on {formatDate(row.assigned_on)}{!mine && row.profiles && ` by ${row.profiles.full_name}`}
                  {(mine || !teacher) && <> <Link href={`/homework/${row.id}`} aria-label={`${mine && teacher ? 'Change' : 'Delete'} ${row.title}`} className="ml-2 text-primary underline underline-offset-4">{mine && teacher ? 'Change' : 'Delete'}</Link></>}
                </p>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {past ? 'No past homework.' : teacher ? 'Nothing is due. Set homework for a class you teach, or share notes without a due date.' : 'Nothing is due. Teachers set homework for the classes they teach.'}
        </p>
      )}
      {((count ?? 0) > PAGE || page > 1) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="text-primary underline underline-offset-4">Previous page</Link> : <span />}
          {(count ?? 0) > page * PAGE && <Link href={href({ page: page + 1 })} className="text-primary underline underline-offset-4">Next page</Link>}
        </nav>
      )}
    </main>
  )
}
