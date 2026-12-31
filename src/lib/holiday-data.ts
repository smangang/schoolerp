import 'server-only'
import { cache } from 'react'
import type { Holiday } from './holidays'
import { createClient } from './supabase/server'

/** Every holiday, the latest first. A school has some twenty a year. */
export const getHolidays = cache(async (): Promise<Holiday[]> => {
  const { data, error } = await (await createClient()).from('holidays').select('id, name, starts, ends, staff_off').order('starts', { ascending: false }).returns<Holiday[]>()
  if (error) throw new Error(`Reading the holidays failed: ${error.message}`)
  return data
})
