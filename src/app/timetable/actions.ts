'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { checkPeriods, type PeriodTime, type Week } from '@/lib/timetable'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function adminClient() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? createClient() : null
}

export async function savePeriods(periods: PeriodTime[]): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !Array.isArray(periods) || !periods.every((row) => typeof row?.start === 'string' && typeof row.end === 'string')) return REFUSED
  const problem = checkPeriods(periods)
  if (problem) return { error: problem }
  const { error } = await supabase.rpc('save_periods', { list: periods.map(({ start, end }) => ({ start, end })) })
  if (error) {
    if (error.code === '23503') return { error: 'A period you removed still has lessons. Clear it in the timetables first.' }
    console.error('Saving the periods failed:', error.message)
    return REFUSED
  }
  revalidatePath('/timetable', 'layout')
  return { done: 'Period times saved' }
}

const REASONS: Record<string, string> = {
  23505: 'A teacher or room was given to another class while you were working. Reload the page to see where. Your unsaved changes will be lost.',
  23503: 'A subject or period was removed while you were working. Reload the page. Your unsaved changes will be lost.',
  P0001: 'One of the teachers no longer teaches here. Reload the page. Your unsaved changes will be lost.',
  P0002: 'This section was deleted.',
}

export async function saveTimetable(section: string, week: Week): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(section) || !week || typeof week !== 'object') return REFUSED
  const lessons = Object.entries(week).map(([at, lesson]) => {
    const match = at.match(/^([1-6]) (\d{1,2})$/)
    if (!match || !isUuid(lesson?.subject_id) || !isUuid(lesson.teacher_id) || !(lesson.room === null || (typeof lesson.room === 'string' && lesson.room.length <= 30))) return null
    return { day: Number(match[1]), period: Number(match[2]), subject: lesson.subject_id, teacher: lesson.teacher_id, room: lesson.room }
  })
  if (lessons.includes(null)) return REFUSED
  const { error } = await supabase.rpc('save_timetable', { target_section: section, lessons })
  if (error) {
    if (REASONS[error.code]) return { error: REASONS[error.code] }
    console.error('Saving a timetable failed:', error.message)
    return REFUSED
  }
  revalidatePath('/timetable', 'layout')
  return { done: 'Timetable saved' }
}
