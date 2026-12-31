import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTargets } from '@/app/homework/data'
import { getSession } from '@/lib/session'
import { getQuiz } from '../data'
import { QuizForm } from '../quiz-form'

export const metadata: Metadata = { title: 'New quiz' }

/** `?from=` starts with the questions of an earlier quiz, for another class. */
export default async function NewQuizPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession()
  if (session?.role !== 'teacher') redirect('/quizzes')
  const [targets, from] = await Promise.all([getTargets(session.id), searchParams.then((query) => getQuiz(query.from))])
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/quizzes" className="text-primary underline underline-offset-4">All quizzes</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">{from ? 'Copy a quiz' : 'New quiz'}</h1>
      {targets.length ? <QuizForm targets={targets} start={from ? { title: from.title, questions: from.questions } : undefined} /> : <p>You have no subjects yet. Ask the super admin to give you a subject or lessons in the timetable.</p>}
    </main>
  )
}
