'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { isChoice } from '@/lib/next-year'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const GONE = { error: 'The school year or a class has changed. Reload the page.' }

async function adminClient() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? createClient() : null
}
function explain(error: { code?: string; message: string }): ActionOutcome {
  if (error.code === 'P0002' || error.code === '23503') return GONE
  if (error.code === 'NY001') return { error: 'The newest backup is more than a day old. Make one under Backups first.' }
  if (error.code === 'NY002') return { error: 'The plan has changed since you opened this page. Check the new numbers and start again.' }
  if (error.code === 'NY003') return { error: `This cannot be undone any more. ${error.message}` }
  console.error('Planning the next school year failed:', error.message)
  return REFUSED
}

export async function chooseSection(year: string, classId: string, sectionId: string | null, choice: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(year) || !isUuid(classId) || (sectionId && !isUuid(sectionId)) || !isChoice(choice)) return REFUSED
  const { error } = await supabase.rpc('choose_next_section', { target: year, class: classId, section: sectionId, choice })
  if (error) return explain(error)
  revalidatePath('/admin/classes/next', 'layout')
  return { done: 'Plan saved' }
}

export async function chooseStudents(year: string, ids: string[], choice: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(year) || !Array.isArray(ids) || !ids.length || ids.length > 5000 || !ids.every(isUuid) || !isChoice(choice)) return REFUSED
  const { error } = await supabase.rpc('choose_next_students', { target: year, ids, choice })
  if (error) return explain(error)
  revalidatePath('/admin/classes/next', 'layout')
  return { done: ids.length === 1 ? 'Saved for 1 student' : `Saved for ${ids.length} students` }
}

export async function startYear(year: string, renumber: boolean, { up, stay, leave }: { up: number; stay: number; leave: number }): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(year) || ![up, stay, leave].every(Number.isInteger)) return REFUSED
  const { error } = await supabase.rpc('start_next_year', { target: year, renumber: renumber === true, up, stay, leave })
  if (error) return explain(error)
  revalidatePath('/', 'layout')
  return { done: 'The new school year has started.' }
}

export async function undoYear(): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase) return REFUSED
  const { data, error } = await supabase.rpc('undo_next_year')
  if (error) return explain(error)
  revalidatePath('/', 'layout')
  return { done: data ? `Everyone is back, except ${data === 1 ? '1 student whose record was' : `${data} students whose records were`} changed after the move.` : 'Everyone is back in the old class.' }
}
