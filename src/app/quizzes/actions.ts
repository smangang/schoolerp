'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkQuiz, type Question } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function clientFor(...roles: string[]) {
  const session = await getSession()
  return session && !session.mustChangePassword && roles.includes(session.role ?? '') ? createClient() : null
}

export interface QuizInput { title: string; questions: Question[]; target?: string; shared?: boolean }

/** `id` is made once by the browser, so a second send does not make the quiz twice. Only a new quiz has a `target`. */
export async function saveQuiz(id: string, input: QuizInput): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher')
  if (!supabase || !isUuid(id)) return REFUSED
  const isNew = input.target !== undefined
  const [subject, section] = String(input.target ?? '').split(' ')
  if (isNew && (!isUuid(subject) || !(section === 'all' || isUuid(section ?? '')))) return { error: 'Choose the class and subject.' }
  const checked = checkQuiz(input.title, input.questions)
  if ('error' in checked) return checked
  const { error } = await supabase.rpc('save_quiz', {
    target_quiz: id, quiz_title: checked.title, quiz_questions: checked.questions,
    ...(isNew && { target_subject: subject, target_section: section === 'all' ? null : section, quiz_shared: input.shared === true }),
  })
  if (error?.code === '42501') return { error: isNew ? 'You no longer teach this subject there. Reload the page.' : REFUSED.error }
  if (error?.code === 'P0002') return { error: 'This quiz has been deleted.' }
  if (error?.code === 'QZ001') return { error: 'A student has answered this quiz in the meantime, so questions and answers can no longer be added or removed. Reload the page.' }
  if (error) {
    console.error('Saving a quiz failed:', error.message)
    return REFUSED
  }
  revalidatePath('/quizzes', 'layout')
  redirect(`/quizzes/${id}`)
}

export async function shareQuiz(id: string, shared: boolean): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher', 'super_admin')
  if (!supabase || !isUuid(id) || typeof shared !== 'boolean') return REFUSED
  const { data, error } = await supabase.from('quizzes').update({ shared }).eq('id', id).select('id')
  if (error || !data.length) {
    if (error) console.error('Sharing a quiz failed:', error.message)
    return REFUSED
  }
  revalidatePath('/quizzes', 'layout')
  return { done: shared ? 'Shared. Students can answer it now.' : 'Hidden. Students no longer see it.' }
}

export async function deleteQuiz(id: string): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher', 'super_admin')
  if (!supabase || !isUuid(id)) return REFUSED
  const { data, error } = await supabase.from('quizzes').delete().eq('id', id).select('id')
  if (error || !data.length) {
    if (error) console.error('Deleting a quiz failed:', error.message)
    return REFUSED
  }
  revalidatePath('/quizzes', 'layout')
  redirect('/quizzes')
}
