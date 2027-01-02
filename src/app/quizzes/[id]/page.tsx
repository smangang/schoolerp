import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { whoFor } from '@/app/homework/data'
import { Pager } from '@/components/pager'
import { paperName } from '@/lib/exams'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { count } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { getQuiz, getQuizResults } from '../data'
import { QuizButtons } from './quiz-buttons'

export const metadata: Metadata = { title: 'Quiz' }

const PAGE = 50

export default async function QuizPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [session, quiz] = await Promise.all([getSession(), params.then(({ id }) => getQuiz(id))])
  if (!quiz) notFound()
  const results = await getQuizResults(quiz.id)
  const own = session?.role === 'teacher' && quiz.teacher_id === session.id
  const tried = results?.students.filter(({ tries }) => tries).length ?? 0
  const { rows, page } = slicePage(results?.students ?? [], readPage(await searchParams), PAGE)
  const cell = 'px-3 py-2 text-right whitespace-nowrap tabular-nums'
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/quizzes" className="text-primary underline underline-offset-4">All quizzes</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{quiz.title}</h1>
      <p className="mt-1 text-lg">{whoFor(quiz)}, {paperName(quiz.subjects)}{!own && quiz.profiles && `, by ${quiz.profiles.full_name}`}</p>
      <p className="font-semibold">{quiz.shared ? 'Shared with students' : 'Not shared yet. Students do not see it.'}</p>
      <QuizButtons id={quiz.id} title={quiz.title} shared={quiz.shared} own={own} />

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Questions</h2>
        {tried > 0 && <p className="text-muted-foreground">The counts are of each student’s first try.</p>}
        <ol className="mt-3 divide-y rounded-lg border bg-card">
          {quiz.questions.map(({ text, options, answer }, i) => (
            <li key={i} className="px-5 py-4">
              <p className="break-words whitespace-pre-line"><strong>{i + 1}.</strong> {text}</p>
              <p className="mt-1 break-words"><span className="text-muted-foreground">Right answer:</span> <span className="font-semibold text-open">{options[answer]}</span></p>
              {tried > 0 && (
                <div className="mt-2 flex items-center gap-3">
                  <div aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-open" style={{ width: `${(100 * results!.right[i]) / tried}%` }} /></div>
                  <span className="shrink-0 tabular-nums">{results!.right[i]} of {tried} right</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section id="students" className="mt-8">
        <h2 className="text-2xl font-bold">Students</h2>
        {!results ? <p>You no longer teach this subject here, so the scores are closed.</p>
          : !results.students.length ? <p>No students here yet.</p> : (
            <>
              <p className="text-muted-foreground">{tried} of {count(results.students.length, 'student')} tried it. After the first try they have seen the right answers.</p>
              <div className="mt-3 overflow-x-auto rounded-lg border bg-card">
                <table className="w-full">
                  <thead className="border-b text-left"><tr>
                    <th scope="col" className="px-3 py-2">Student</th><th scope="col" className={cell}>First try</th><th scope="col" className={cell}>Best</th><th scope="col" className={cell}>Tries</th>
                  </tr></thead>
                  <tbody className="divide-y">
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row" className="px-3 py-2 text-left font-normal break-words">{row.full_name}{(quiz.sections ? row.roll_no : row.section_name) && <span className="text-muted-foreground">, {quiz.sections ? `roll ${row.roll_no}` : row.section_name}</span>}</th>
                        {row.tries ? <>
                          <td className={cell}>{row.first} of {quiz.question_count}</td><td className={cell}>{row.best} of {quiz.question_count}</td><td className={cell}>{row.tries}</td>
                        </> : <td colSpan={3} className="px-3 py-2 text-right text-muted-foreground">Not tried yet</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={page} size={PAGE} total={results.students.length} href={(to) => `${address(`/quizzes/${quiz.id}`, { page: to })}#students`} />
            </>
          )}
      </section>
    </main>
  )
}
