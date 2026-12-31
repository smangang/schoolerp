import type { Metadata } from 'next'
import Link from 'next/link'
import { paperName } from '@/lib/exams'
import { count as counted } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { getChild } from '../../data'
import { getChildQuizzes, howItWent } from '../../quiz-data'

export const metadata: Metadata = { title: 'Practice quizzes' }
const PAGE = 20

export default async function ChildQuizzes({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [child, query, session] = [await getChild((await params).id), await searchParams, await getSession()]
  const page = typeof query.page === 'string' && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1
  const { rows, count } = child.status === 'Active' ? await getChildQuizzes(child, { page, size: PAGE }) : { rows: [], count: 0 }
  const student = session?.role === 'student'
  const base = `/family/${child.id}/quizzes`
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 text-3xl font-bold">Practice quizzes</h1>
      <p className="mt-1 mb-6">{student ? 'Practise as often as you like. These scores are not marks.' : `${child.full_name} answers these from their own account. The scores are practice, not marks.`}</p>
      {rows.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
            <li key={row.id} className="px-5 py-4">
              <p className="flex flex-wrap justify-between gap-x-6">
                <span className="font-semibold">{paperName(row.subjects)}</span>
                <span className={row.tries ? 'font-semibold text-open tabular-nums' : 'text-muted-foreground'}>{howItWent(row)}</span>
              </p>
              <h2 className="text-xl font-bold break-words">{student || row.latest ? <Link href={`${base}/${row.id}`} className={link}>{row.title}</Link> : row.title}</h2>
              <p className="text-muted-foreground">{counted(row.question_count, 'question')}</p>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No quizzes yet. They appear here when a teacher shares one.</p>}
      {(count > PAGE || page > 1) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between">
          {page > 1 ? <Link href={`${base}?page=${page - 1}`} className={link}>Previous page</Link> : <span />}
          {count > page * PAGE && <Link href={`${base}?page=${page + 1}`} className={link}>Next page</Link>}
        </nav>
      )}
    </main>
  )
}
