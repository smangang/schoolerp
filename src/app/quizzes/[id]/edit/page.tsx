import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/session'
import { getQuiz } from '../../data'
import { QuizForm } from '../../quiz-form'

export const metadata: Metadata = { title: 'Change quiz' }

export default async function ChangeQuizPage({ params }: { params: Promise<{ id: string }> }) {
  const [session, quiz] = await Promise.all([getSession(), params.then(({ id }) => getQuiz(id))])
  if (!quiz || session?.role !== 'teacher' || quiz.teacher_id !== session.id) notFound()
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/quizzes/${quiz.id}`} className="text-primary underline underline-offset-4">Back to the quiz</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Change quiz</h1>
      {quiz.answered && <p className="mb-6 border-l-4 border-wait bg-card px-4 py-3">Students have answered this quiz. You can correct the wording and the right answers, and scores follow. Keep the questions and answers in the same order. To add or remove any, copy the quiz.</p>}
      <QuizForm id={quiz.id} start={{ title: quiz.title, questions: quiz.questions }} fixed={quiz.answered} />
    </main>
  )
}
