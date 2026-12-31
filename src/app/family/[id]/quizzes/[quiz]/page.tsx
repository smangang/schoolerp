import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { paperName } from '@/lib/exams'
import { MAX_TRIES } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { getChild } from '../../../data'
import { getChildQuizzes, getPaper, getReview, howItWent } from '../../../quiz-data'
import { TakeQuiz } from './take-quiz'

export const metadata: Metadata = { title: 'Quiz' }

/** The questions to answer, or how the latest try went. Parents only see how it went. */
export default async function ChildQuizPage({ params, searchParams }: { params: Promise<{ id: string; quiz: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, quiz: quizId }, query, session] = await Promise.all([params, searchParams, getSession()])
  const child = await getChild(id)
  const quiz = (await getChildQuizzes(child, { only: quizId })).rows[0]
  if (!quiz || child.status !== 'Active') notFound()
  const student = session?.role === 'student'
  const more = student && quiz.tries < MAX_TRIES
  const answering = more && (!quiz.latest || query.again === '1')
  const [paper, review] = await Promise.all([answering ? getPaper(quiz.id) : null, !answering && quiz.latest ? getReview(quiz.latest) : null])
  const base = `/family/${id}/quizzes`
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={base} className="text-primary underline underline-offset-4">All quizzes</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{quiz.title}</h1>
      <p className="mb-6 text-lg">{paperName(quiz.subjects)}</p>
      {paper && <TakeQuiz key={paper.version} student={id} quiz={quiz.id} title={quiz.title} version={paper.version} questions={paper.questions} />}
      {review && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-primary p-5 text-primary-foreground">
            <div>
              <p className="text-3xl font-bold tabular-nums">{review.score} of {review.total} right</p>
              {quiz.tries > 1 && <p>This was try {quiz.tries}. {howItWent(quiz)}.</p>}
            </div>
            {more && <Link href={`${base}/${quiz.id}?again=1`} className={buttonVariants({ variant: 'signal' })}>Try again</Link>}
          </div>
          <ol className="mt-5 space-y-5">
            {review.questions.map(({ text, options, answer, why }, i) => {
              const chosen = review.answers[i], right = chosen === answer
              return (
                <li key={i} className="rounded-lg border bg-card p-5">
                  <p className="text-lg font-semibold break-words whitespace-pre-line">{i + 1}. {text}</p>
                  <p className={cn('mt-1 font-bold', right ? 'text-open' : 'text-destructive')}>{right ? 'Right' : chosen === null ? 'Not answered' : 'Wrong'}</p>
                  <ul className="mt-2 space-y-1">
                    {options.map((option, at) => (
                      <li key={at} className={cn('rounded-md border-2 px-4 py-2 break-words', at === answer ? 'border-open' : at === chosen ? 'border-destructive' : 'border-transparent')}>
                        {option}
                        {(at === answer || at === chosen) && <span className={cn('block font-semibold', at === answer ? 'text-open' : 'text-destructive')}>{at !== answer ? 'Chosen' : right ? 'Chosen, right answer' : 'Right answer'}</span>}
                      </li>
                    ))}
                  </ul>
                  {why && <p className="mt-3 border-l-4 border-primary pl-3 break-words whitespace-pre-line">{why}</p>}
                </li>
              )
            })}
          </ol>
        </>
      )}
      {!paper && !review && <p>Not tried yet. The questions open from {child.full_name}’s own account.</p>}
    </main>
  )
}
