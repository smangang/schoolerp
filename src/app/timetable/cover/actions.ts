'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { isDate } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function adminClient() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? createClient() : null
}

export async function saveCover(day: string, changes: { section: string; period: number; teacher: string | null }[]): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || typeof day !== 'string' || !isDate(day) || !Array.isArray(changes) || !changes.every((row) => isUuid(row?.section) && Number.isInteger(row.period) && (row.teacher === null || isUuid(row.teacher)))) return REFUSED
  const { error } = await supabase.rpc('save_cover', { day, changes: changes.map(({ section, period, teacher }) => ({ section, period, teacher })) })
  if (error) {
    if (['23514', '23505'].includes(error.code)) return { error: 'The timetable, a leave or another substitute changed while you were working. Reload the page and choose again.' }
    console.error('Saving substitutes failed:', error.message)
    return REFUSED
  }
  // The notice about lessons without a teacher is on every screen.
  revalidatePath('/', 'layout')
  return { done: 'Substitutes saved' }
}

/** `id` is made by the browser, so a second send does not record it twice. */
export async function recordAbsence(id: string, teacher: string, day: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id) || typeof day !== 'string' || !isDate(day)) return REFUSED
  if (!isUuid(teacher)) return { error: 'Choose the teacher.' }
  const { error } = await supabase.rpc('record_absence', { request: id, teacher, day })
  if (error && error.code !== '23505') {
    if (error.code === 'LV001') return { error: 'This teacher already has a leave request for this day. Decide it under Leave.' }
    if (error.code === '23514') return { error: 'This teacher or day can no longer be chosen. Reload the page.' }
    console.error('Recording an absence failed:', error.message)
    return REFUSED
  }
  revalidatePath('/', 'layout')
  return { done: 'Marked as away' }
}
