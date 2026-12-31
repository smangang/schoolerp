import 'server-only'
import { cache } from 'react'
import { isUuid } from '@/lib/admission-form'
import type { AttendanceStatus } from '@/lib/attendance'
import { createClient } from '@/lib/supabase/server'

/** The section's name, or null when it does not exist. */
export const getSection = cache(async (id: string) => {
  if (!isUuid(id)) return null
  const { data, error } = await (await createClient()).from('sections').select('section_name, classes!inner(name)').eq('id', id)
    .maybeSingle<{ section_name: string; classes: { name: string } }>()
  if (error) throw new Error(`Reading a section failed: ${error.message}`)
  return data && `${data.classes.name} ${data.section_name}`
})

export interface MonthRow { id: string; full_name: string; roll_no: number | null; days: Record<string, AttendanceStatus> }

/** Everyone in the section with their marks of a month, given as YYYY-MM. */
export async function getMonth(section: string, month: string): Promise<MonthRow[]> {
  const { data, error } = await (await createClient()).rpc('attendance_month', { target_section: section, first_day: `${month}-01` })
  if (error) throw new Error(`Reading a month of attendance failed: ${error.message}`)
  return data
}
