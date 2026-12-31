'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { ATTENDANCE_STATUSES, canMark, type AttendanceStatus } from '@/lib/attendance'
import { isDate } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The register was not saved. Sign in again and retry.' }

export async function saveRegister(section: string, day: string, marks: Record<string, AttendanceStatus>): Promise<ActionOutcome> {
  const session = await getSession()
  if (!session || session.mustChangePassword || !isUuid(section) || !isDate(day) || !marks || typeof marks !== 'object') return REFUSED
  if (!canMark(session.role, day)) return { error: 'This day can no longer be changed here. Ask the super admin.' }
  const entries = Object.entries(marks)
  if (!entries.length || entries.length > 1000 || !entries.every(([id, status]) => isUuid(id) && ATTENDANCE_STATUSES.includes(status))) return REFUSED
  const { data: saved, error } = await (await createClient()).rpc('save_attendance', { target_section: section, day, marks })
  if (error || !saved) {
    if (error) console.error('Saving attendance failed:', error.message)
    return REFUSED
  }
  revalidatePath('/attendance', 'layout')
  const left = entries.length - saved
  if (!left) return { done: 'Register saved' }
  return { done: `Register saved. ${left === 1 ? '1 student is' : `${left} students are`} no longer in this section and ${left === 1 ? 'was' : 'were'} left out.` }
}

/** For a register taken by mistake, such as on a holiday. */
export async function clearRegister(section: string, day: string): Promise<ActionOutcome> {
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword || !isUuid(section) || !isDate(day)) return REFUSED
  const { error } = await (await createClient()).from('attendance').delete().eq('section_id', section).eq('date', day)
  if (error) {
    console.error('Clearing attendance failed:', error.message)
    return { error: 'The register was not cleared. Try again in a moment.' }
  }
  revalidatePath('/attendance', 'layout')
  return { done: 'Register cleared' }
}
