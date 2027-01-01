import 'server-only'
import { createClient } from '@/lib/supabase/server'

export interface MeritStudent { id: string; full_name: string; admission_no: string; section: string; rank: number; score: number; certificate: string | null }
export interface MeritClass { name: string; size: number; students: MeritStudent[] }
interface Year { academic_year_id: string; merit_count: number; academic_years: { name: string; start_date: string } }

/** The years with a published report, newest first. */
export async function getMeritYears(): Promise<{ id: string; name: string; count: number }[]> {
  const { data, error } = await (await createClient()).from('year_reports').select('academic_year_id, merit_count, academic_years(name, start_date)').not('published_at', 'is', null).returns<Year[]>()
  if (error) throw new Error(`Reading the year reports failed: ${error.message}`)
  return data.sort((a, b) => b.academic_years.start_date.localeCompare(a.academic_years.start_date)).map(({ academic_year_id, merit_count, academic_years }) => ({ id: academic_year_id, name: academic_years.name, count: merit_count }))
}

export async function getMerit(year: string): Promise<{ year: string; classes: MeritClass[] } | null> {
  const supabase = await createClient()
  const [found, list] = await Promise.all([supabase.from('academic_years').select('name').eq('id', year).maybeSingle<{ name: string }>(), supabase.rpc('merit_list', { target_year: year })])
  if (found.error || list.error) throw new Error(`Reading the merit students failed: ${(found.error ?? list.error)?.message}`)
  return found.data && { year: found.data.name, classes: list.data as MeritClass[] }
}
