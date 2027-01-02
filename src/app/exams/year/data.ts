import 'server-only'
import { cache } from 'react'
import { isUuid } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'
import type { Stage, YearResults, YearRules, YearSettings } from '@/lib/year-report'

export interface YearReport {
  id: string
  name: string
  exams: { id: string; name: string; term: string; results_published: boolean; weight: number | null }[]
  /** Null until the super admin has chosen the exams that count. */
  report: YearSettings | null
}

export const getYearReport = cache(async (id: string): Promise<YearReport | null> => {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  const [year, exams] = await Promise.all([
    supabase.from('academic_years').select('id, name, year_reports(signed, published_at, signature)').eq('id', id).maybeSingle<{ id: string; name: string; year_reports: YearSettings | null }>(),
    supabase.from('exams').select('id, name, term, results_published, year_report_exams(weight)').eq('academic_year_id', id).order('created_at').order('id')
      .returns<{ id: string; name: string; term: string; results_published: boolean; year_report_exams: { weight: number } | null }[]>(),
  ])
  const error = year.error ?? exams.error
  if (error) throw new Error(`Reading a year report failed: ${error.message}`)
  return year.data && {
    id: year.data.id, name: year.data.name, report: year.data.year_reports,
    exams: exams.data!.map(({ year_report_exams, ...exam }) => ({ ...exam, weight: year_report_exams?.weight ?? null })),
  }
})

export interface YearRulesOfSchool {
  stages: Record<Stage, YearRules>
  classes: { id: string; name: string; stage: Stage; subjects: string[] }[]
}

/** The saved rules, or those of the boards. Null for anyone but a super admin. */
export async function getYearRules(year: string): Promise<YearRulesOfSchool | null> {
  const { data, error } = await (await createClient()).rpc('year_rules', { target_year: year })
  if (error) throw new Error(`Reading the rules of a year report failed: ${error.message}`)
  return data
}

export interface YearSection { section_id: string; name: string; students: number; incomplete: number }

/** The sections this person may see. */
export const getYearSections = cache(async (year: string): Promise<YearSection[]> => {
  const { data, error } = await (await createClient()).rpc('year_sections', { target_year: year })
  if (error) throw new Error(`Reading the sections of a year report failed: ${error.message}`)
  return data as YearSection[]
})

export const getYearResults = cache(async (year: string, section: string): Promise<YearResults | null> => {
  const { data, error } = await (await createClient()).rpc('year_results', { target_year: year, target_section: section })
  if (error) throw new Error(`Reading year results failed: ${error.message}`)
  return data
})
