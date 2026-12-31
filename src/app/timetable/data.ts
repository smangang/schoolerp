import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { NamedLesson, Period } from '@/lib/timetable'

export const getPeriods = cache(async (): Promise<Period[]> => {
  const { data, error } = await (await createClient()).from('periods').select('period_no, start_time, end_time').order('period_no')
  if (error) throw new Error(`Reading the periods failed: ${error.message}`)
  return data
})

export interface MyCover { day: string; period: number; start_time: string; end_time: string; section_id: string; section: string; subject: string; room: string | null; absent: string }

/** The lessons the signed-in teacher takes for others, from today on. */
export const getMyCovers = cache(async (): Promise<MyCover[]> => {
  const { data, error } = await (await createClient()).rpc('my_covers')
  if (error) throw new Error(`Reading lessons for others failed: ${error.message}`)
  return data as MyCover[]
})

export async function getWeek(of: { section?: string; teacher?: string }): Promise<NamedLesson[]> {
  const { data, error } = await (await createClient()).rpc('timetable_week', { target_section: of.section ?? null, target_teacher: of.teacher ?? null })
  if (error) throw new Error(`Reading a timetable failed: ${error.message}`)
  return data as NamedLesson[]
}
