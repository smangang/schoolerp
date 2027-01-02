'use server'
import { revalidatePath } from 'next/cache'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { checkTimings, type Timing } from '@/lib/timings'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The timings were not saved. Sign in again and retry.' }

const isTiming = (row: Timing) => [row?.name, row?.day_start, row?.day_end].every((text) => typeof text === 'string') && Array.isArray(row.periods)
  && row.periods.every((period) => typeof period?.start === 'string' && typeof period.end === 'string')

export async function saveTimings(list: Timing[]): Promise<ActionOutcome> {
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword || !Array.isArray(list) || !list.every(isTiming)) return REFUSED
  const problem = checkTimings(list)
  if (problem) return { error: problem }
  const { error } = await (await createClient()).rpc('save_timings', {
    list: list.map(({ name, from_month, from_day, day_start, day_end, periods }) => ({ name, from_month, from_day, day_start, day_end, periods: periods.map(({ start, end }) => ({ start, end })) })),
  })
  if (error) {
    if (error.code === '23503') return { error: 'A period you removed still has lessons. Clear it in the timetables first.' }
    console.error('Saving the school timings failed:', error.message)
    return REFUSED
  }
  // The website shows them too.
  revalidatePath('/', 'layout')
  return { done: 'School timings saved' }
}
