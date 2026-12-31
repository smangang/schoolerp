import type { Metadata } from 'next'
import Link from 'next/link'
import { whoFor } from '@/app/homework/data'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { paperName } from '@/lib/exams'
import { count as counted } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { QUIZ, type Quiz } from './data'

export const metadata: Metadata = { title: 'Practice quizzes' }
const PAGE = 30

/** A teacher's own quizzes, or all of them for the super admin. */
export default async function QuizzesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams
  const page = typeof query.page === 'string' && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1
  const [session, supabase] = await Promise.all([getSession(), createClient()])
  const teacher = session!.role === 'teacher'
  const { data, error, count } = await supabase.from('quizzes').select(QUIZ, { count: 'exact' })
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
          {teacher ? 'No quizzes yet. Write a few multiple-choice questions for a class you teach. The portal marks the answers.' : 'No quizzes yet. Teachers write them for the subjects they teach.'}
        </p>
      )}
      {((count ?? 0) > PAGE || page > 1) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between">
          {page > 1 ? <Link href={`/quizzes?page=${page - 1}`} className={link}>Previous page</Link> : <span />}
          {(count ?? 0) > page * PAGE && <Link href={`/quizzes?page=${page + 1}`} className={link}>Next page</Link>}
        </nav>
      )}
    </main>
  )
}
