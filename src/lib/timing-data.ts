import 'server-only'
import { cache } from 'react'
import { createClient } from './supabase/server'
import type { Timing } from './timings'

/** The sets of school timings by their dates. None until the super admin saves them. */
export const getTimings = cache(async (): Promise<Timing[]> => {
  const { data, error } = await (await createClient()).from('school_timings').select('name, from_month, from_day, day_start, day_end, periods').order('from_month').order('from_day').returns<Timing[]>()
  if (error) throw new Error(`Reading the school timings failed: ${error.message}`)
  return data.map((timing) => ({ ...timing, day_start: timing.day_start.slice(0, 5), day_end: timing.day_end.slice(0, 5) }))
})
