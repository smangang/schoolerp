import 'server-only'
import { isUuid } from '@/lib/admission-form'
import type { Answers, AskedQuestion, Question } from '@/lib/quizzes'
import { createClient } from '@/lib/supabase/server'
import type { Child } from './data'

interface QuizRow { id: string; title: string; question_count: number; subjects: { name: string; type: 'Theory' | 'Practical' } }
export interface ChildQuiz extends QuizRow { tries: number; best: number; /** The latest finished attempt. */ latest: string | null }
const QUIZ = 'id, title, question_count, subjects(name, type)'

/** The shared quizzes of one child's class with how they went, newest first. `only` is a single quiz. */
export async function getChildQuizzes({ id, class_id, section_id }: Child, { page = 1, size = 20, only }: { page?: number; size?: number; only?: string } = {}): Promise<{ rows: ChildQuiz[]; count: number }> {
  if (only && !isUuid(only)) return { rows: [], count: 0 }
  const supabase = await createClient()
  let query = supabase.from('quizzes').select(QUIZ, { count: 'exact' }).eq('shared', true)
    .eq('class_id', class_id).or(section_id ? `section_id.is.null,section_id.eq.${section_id}` : 'section_id.is.null')
  if (only) query = query.eq('id', only)
  const { data, error, count } = await query.order('created_at', { ascending: false }).order('id').range((page - 1) * size, page * size - 1).returns<QuizRow[]>()
  // PGRST103: a page after the last one.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading quizzes failed: ${error.message}`)
  if (!data?.length) return { rows: [], count: count ?? 0 }
  const attempts = await supabase.from('quiz_attempts').select('id, quiz_id, score').eq('student_id', id).in('quiz_id', data.map((row) => row.id))
    .order('finished_at').order('id').returns<{ id: string; quiz_id: string; score: number }[]>()
  if (attempts.error) throw new Error(`Reading quiz scores failed: ${attempts.error.message}`)
  return {
    count: count ?? 0,
    rows: data.map((row) => {
      const own = attempts.data.filter(({ quiz_id }) => quiz_id === row.id)
      return { ...row, tries: own.length, best: Math.max(0, ...own.map(({ score }) => score)), latest: own.at(-1)?.id ?? null }
    }),
  }
}

export interface Paper { version: number; questions: AskedQuestion[] }

/** The questions, for the student only and without the right answers. */
export async function getPaper(quiz: string): Promise<Paper | null> {
  const { data, error } = await (await createClient()).rpc('quiz_paper', { target_quiz: quiz })
  if (error) throw new Error(`Reading a quiz failed: ${error.message}`)
  return data
}

export interface Review { score: number; total: number; finished_at: string; answers: Answers; questions: Question[] }

export async function getReview(attempt: string): Promise<Review | null> {
  const { data, error } = await (await createClient()).rpc('quiz_review', { attempt })
  if (error) throw new Error(`Reading quiz answers failed: ${error.message}`)
  return data
}

export const howItWent = ({ tries, best, question_count }: Pick<ChildQuiz, 'tries' | 'best' | 'question_count'>) =>
  tries ? `${tries === 1 ? '' : 'Best '}${best} of ${question_count}${tries === 1 ? '' : `, ${tries} tries`}` : 'Not tried yet'
