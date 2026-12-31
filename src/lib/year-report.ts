import type { ExamPaper, Grade, MarkStatus } from './exams.ts'

/** As many as fit side by side on a report card. */
export const MAX_COUNTED = 6

export interface CountedExam { id: string; name: string; term: string; weight: number }
export type YearSubject = Pick<ExamPaper, 'subject_id' | 'name' | 'type'>
/** A null status is a mark that was never entered. */
export interface YearMark { status: MarkStatus | null; marks: number | null; max: number }
/** One student's year. Results are percentages, worked out by the database. */
export interface YearRow {
  id: string
  full_name: string
  admission_no: string
  roll_no: number | null
  dob: string | null
  guardian_name: string | null
  /** By subject, with the marks by exam. An exam the student did not take is left out, and an exempt subject has no result. */
  subjects: Record<string, { result: number | null; exams: Record<string, YearMark> }>
  totals: Record<string, { total: number; maximum: number }>
  score: number | null
  missing: number
  passed: boolean
  rank: number | null
  class_size: number
  came: number
  days: number
  remark: string | null
}
export interface YearResults { exams: CountedExam[]; subjects: YearSubject[]; students: YearRow[] }
export interface YearSettings { pass_percent: number; show_rank: boolean; grades: Grade[]; published_at: string | null }

/** Weights as typed. Exams left empty do not count. */
export function checkWeights(rows: { exam: string; weight: string }[]): { weights: Record<string, number> } | { error: string } {
  const filled = rows.map(({ exam, weight }) => ({ exam, weight: weight.trim() })).filter(({ weight }) => weight && weight !== '0')
  if (!filled.length) return { error: 'Enter how much at least one exam counts.' }
  if (filled.length > MAX_COUNTED) return { error: `Up to ${MAX_COUNTED} exams fit on the report card.` }
  if (filled.some(({ weight }) => !/^\d{1,3}$/.test(weight) || Number(weight) > 100)) return { error: 'Enter whole numbers from 1 to 100.' }
  const sum = filled.reduce((total, { weight }) => total + Number(weight), 0)
  if (sum !== 100) return { error: `The exams have to add up to 100%. Now they make ${sum}%.` }
  return { weights: Object.fromEntries(filled.map(({ exam, weight }) => [exam, Number(weight)])) }
}

/** "41/50", "Absent", or a dash when the student did not take that exam. */
export function showYearMark(mark: YearMark | undefined): string {
  if (!mark) return '–'
  if (mark.status === null) return 'Not entered'
  return mark.status === 'Marked' ? `${mark.marks}/${mark.max}` : mark.status
}

export const yearOutcome = ({ missing, score, passed }: Pick<YearRow, 'missing' | 'score' | 'passed'>) =>
  missing ? 'Incomplete' : score === null ? 'Exempt' : passed ? 'Passed' : 'Not passed'
