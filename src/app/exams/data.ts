import 'server-only'
import { cache } from 'react'
import { isUuid } from '@/lib/admission-form'
import type { ExamPaper, Grade, ResultRow } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'

export interface Exam {
  id: string
  name: string
  term: string
  results_published: boolean
  published_at: string | null
  pass_percent: number
  show_rank: boolean
  grades: Grade[]
  academic_year_id: string
  academic_years: { name: string; start_date: string; end_date: string }
}
export const EXAM = 'id, name, term, results_published, published_at, pass_percent, show_rank, grades, academic_year_id, academic_years(name, start_date, end_date)'

export const getExam = cache(async (id: string): Promise<Exam | null> => {
  if (!isUuid(id)) return null
  const { data, error } = await (await createClient()).from('exams').select(EXAM).eq('id', id).maybeSingle<Exam>()
  if (error) throw new Error(`Reading an exam failed: ${error.message}`)
  return data
})

/** Newest first. */
export async function getExams(): Promise<Exam[]> {
  const { data, error } = await (await createClient()).from('exams').select(EXAM).order('created_at', { ascending: false }).returns<Exam[]>()
  if (error) throw new Error(`Reading the exams failed: ${error.message}`)
  return data
}

export interface SectionProgress {
  class_id: string
  section_id: string
  /** Class and section, such as "Class 1 A". */
  name: string
  students: number
  papers: (Pick<ExamPaper, 'subject_id' | 'name' | 'type'> & { can_enter: boolean; missing: number })[]
}

/** The sections this person may see, with how many marks are missing. */
export const getProgress = cache(async (exam: string): Promise<SectionProgress[]> => {
  const { data, error } = await (await createClient()).rpc('exam_progress', { target_exam: exam })
  if (error) throw new Error(`Reading the progress of an exam failed: ${error.message}`)
  return data as SectionProgress[]
})

/** Null when this person may not see them, or not yet. */
export const getResults = cache(async (exam: string, section: string): Promise<{ papers: ExamPaper[]; students: ResultRow[] } | null> => {
  const { data, error } = await (await createClient()).rpc('exam_results', { target_exam: exam, target_section: section })
  if (error) throw new Error(`Reading exam results failed: ${error.message}`)
  return data
})

/** The class teacher and the super admin write the remarks on report cards. */
export async function canWriteRemarks(section: string): Promise<boolean> {
  const session = await getSession()
  if (session?.role !== 'teacher') return session?.role === 'super_admin'
  const { data, error } = await (await createClient()).from('sections').select('id').eq('id', section).eq('class_teacher_id', session.id).maybeSingle()
  if (error) throw new Error(`Reading a class teacher failed: ${error.message}`)
  return Boolean(data)
}

export interface PaperDate extends ExamPaper { paper_date: string | null; start_time: string | null; end_time: string | null }

/** The papers of one class in the order they are held. */
export async function getPapers(exam: string, classId: string): Promise<PaperDate[]> {
  const { data, error } = await (await createClient()).from('exam_papers')
    .select('subject_id, max_marks, paper_date, start_time, end_time, subjects!inner(name, type, class_id)').eq('exam_id', exam).eq('subjects.class_id', classId)
    .order('paper_date', { nullsFirst: false }).order('start_time', { nullsFirst: false })
    .returns<(Omit<PaperDate, 'name' | 'type'> & { subjects: Pick<ExamPaper, 'name' | 'type'> })[]>()
  if (error) throw new Error(`Reading exam papers failed: ${error.message}`)
  return data.map(({ subjects, ...paper }) => ({ ...paper, name: subjects.name, type: subjects.type }))
}
