import type { Metadata } from 'next'
import Link from 'next/link'
import { whoFor } from '@/app/homework/data'
import { ListFilter } from '@/components/list-filter'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { paperName } from '@/lib/exams'
import { address, one, readPage, type Query } from '@/lib/paging'
import { count as counted } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { QUIZ, type Quiz } from './data'

export const metadata: Metadata = { title: 'Practice quizzes' }
const PAGE = 30

/** A teacher's own quizzes, or all of them for the super admin. */
export default async function QuizzesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const page = readPage(query)
  const [session, supabase] = await Promise.all([getSession(), createClient()])
  const teacher = session!.role === 'teacher'
  const overview = await supabase.rpc('attendance_overview', { day: today() })
  if (overview.error) throw new Error(`Reading sections failed: ${overview.error.message}`)
  const sections = overview.data as { section_id: string; class_name: string; section_name: string }[]
  const section = sections.find(({ section_id }) => section_id === one(query, 'section'))?.section_id ?? ''
  let list = supabase.from('quizzes').select(QUIZ, { count: 'exact' })
  if (section) {
    // A quiz for the whole class is one for the section too.
    const { data } = await supabase.from('sections').select('class_id').eq('id', section).single()
    list = list.or(`section_id.eq.${section},and(section_id.is.null,class_id.eq.${data!.class_id})`)
  }
  const { data, error, count } = await list
    .order('created_at', { ascending: false }).order('id').range((page - 1) * PAGE, page * PAGE - 1).returns<Quiz[]>()
  // PGRST103: a page after the last one.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading quizzes failed: ${error.message}`)
  const rows = data ?? []
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Practice quizzes</h1>
        {teacher && <Link href="/quizzes/new" className={buttonVariants()}>New quiz</Link>}
      </div>
      {sections.length > 1 && (rows.length > 0 || section) && <ListFilter path="/quizzes" choices={[{ name: 'section', label: 'Class', value: section, options: [['', 'All classes'], ...sections.map((row) => [row.section_id, `${row.class_name} ${row.section_name}`] as const)] }]} />}
      {rows.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
            <li key={row.id} className="px-5 py-4">
              <p className="flex flex-wrap justify-between gap-x-6">
                <span className="font-semibold">{whoFor(row)}, {paperName(row.subjects)}</span>
                <span className={cn(row.shared ? 'text-open' : 'text-wait', 'font-semibold')}>{row.shared ? 'Shared' : 'Not shared'}</span>
              </p>
              <h2 className="text-xl font-bold break-words"><Link href={`/quizzes/${row.id}`} className={link}>{row.title}</Link></h2>
              <p className="text-muted-foreground">{counted(row.question_count, 'question')}, made on {formatDate(row.created_at)}{!teacher && row.profiles && ` by ${row.profiles.full_name}`}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {section || page > 1 ? 'No quizzes here.' : teacher ? 'No quizzes yet. Write a few multiple-choice questions for a class you teach. The portal marks the answers.' : 'No quizzes yet. Teachers write them for the subjects they teach.'}
        </p>
      )}
      <Pager page={page} size={PAGE} total={count ?? 0} href={(to) => address('/quizzes', { section, page: to })} />
    </main>
  )
}
