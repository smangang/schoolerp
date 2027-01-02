import 'server-only'
import { cache } from 'react'
import { today } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { NamedLesson, Period } from '@/lib/timetable'

/** The periods with their times on a day, which follow the school timings of that season. */
export const getPeriods = cache(async (day = today()): Promise<Period[]> => {
  const { data, error } = await (await createClient()).rpc('periods_on', { day })
  if (error) throw new Error(`Reading the periods failed: ${error.message}`)
  return data as Period[]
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
