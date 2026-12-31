import 'server-only'
import { isUuid } from '@/lib/admission-form'
import type { Question } from '@/lib/quizzes'
import { createClient } from '@/lib/supabase/server'

export interface Quiz {
  id: string
  teacher_id: string
  title: string
  question_count: number
  shared: boolean
  answered: boolean
  created_at: string
  classes: { name: string }
  sections: { section_name: string } | null
  subjects: { name: string; type: 'Theory' | 'Practical' }
  profiles: { full_name: string } | null
}
export const QUIZ = 'id, teacher_id, title, question_count, shared, answered, created_at, classes(name), sections(section_name), subjects(name, type), profiles(full_name)'

export interface FullQuiz extends Quiz { questions: Question[] }

/** One quiz with its right answers. Row-level security keeps it from everyone but its teacher and the super admin. */
export async function getQuiz(id: unknown): Promise<FullQuiz | null> {
  if (typeof id !== 'string' || !isUuid(id)) return null
  const { data, error } = await (await createClient()).from('quizzes').select(`${QUIZ}, quiz_questions(questions)`).eq('id', id)
    .maybeSingle<Quiz & { quiz_questions: { questions: Question[] } | null }>()
  if (error) throw new Error(`Reading a quiz failed: ${error.message}`)
  return data?.quiz_questions ? { ...data, questions: data.quiz_questions.questions } : null
}

export interface QuizResults {
  students: { id: string; full_name: string; roll_no: number | null; section_name: string | null; tries: number; first: number | null; best: number | null }[]
  /** How many got each question right at their first try. */
  right: number[]
}

/** Null for a teacher who no longer teaches the subject there. */
export async function getQuizResults(id: string): Promise<QuizResults | null> {
  const { data, error } = await (await createClient()).rpc('quiz_results', { target_quiz: id })
  if (error) throw new Error(`Reading quiz results failed: ${error.message}`)
  return data
}
