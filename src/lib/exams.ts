import { isDate } from './dates.ts'

export type MarkStatus = 'Marked' | 'Absent' | 'Exempt'
export interface Mark { status: MarkStatus; marks: number | null }
export interface Grade { grade: string; from: number }

export interface ExamPaper { subject_id: string; name: string; type: 'Theory' | 'Practical'; max_marks: number }
/** One student's line in the results. Totals and ranks come from the database. */
export interface ResultRow {
  id: string
  full_name: string
  admission_no: string
  roll_no: number | null
  dob: string | null
  guardian_name: string | null
  /** By subject. A subject without an entry has no mark yet. */
  marks: Record<string, Mark>
  total: number
  maximum: number
  missing: number
  passed: boolean
  rank: number | null
  class_size: number
  came: number
  days: number
  /** The class teacher's remark for the report card. */
  remark: string | null
}

export const MAX_GRADES = 10
export const MAX_MARKS = 1000
/** What fits on a report card. The database has the same limit. */
export const MAX_REMARK = 300

export const paperName = ({ name, type }: Pick<ExamPaper, 'name' | 'type'>) => (type === 'Practical' ? `${name} (practical)` : name)

const hundredths = (value: number) => Math.round(value * 100)

/** Cut to two decimals, never rounded up, so that 90.996 does not print as 91 beside the grade for 90. */
export const percent = (marks: number, maximum: number): number | null =>
  maximum > 0 ? Math.floor((hundredths(marks) * 10_000) / hundredths(maximum)) / 100 : null

/** `grades` is sorted from the highest. */
export const gradeFor = (value: number | null, grades: Grade[]): string =>
  value === null ? '' : (grades.find(({ from }) => value >= from)?.grade ?? '')

/** Whether one paper is passed, by the same rule as the database. */
export const passes = (mark: Mark | undefined, maximum: number, passPercent: number) =>
  mark?.status === 'Exempt' || (mark?.status === 'Marked' && hundredths(mark.marks ?? 0) * 100 >= passPercent * hundredths(maximum))

/** Marks as typed. Null when it is not a number from 0 to the maximum with at most two decimals. */
export function parseMark(text: string, maximum: number): number | null {
  const plain = text.trim()
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(plain)) return null
  return Number(plain) <= maximum ? Number(plain) : null
}

export const showMark = (mark: Mark | undefined) =>
  mark ? { Marked: String(mark.marks), Absent: 'Absent', Exempt: 'Exempt' }[mark.status] : ''

export const outcome = ({ missing, maximum, passed }: Pick<ResultRow, 'missing' | 'maximum' | 'passed'>) =>
  missing ? 'Incomplete' : !maximum ? 'Exempt' : passed ? 'Passed' : 'Not passed'

/** Grades from a form with one name and one starting percentage in each row. Empty rows are left out. */
export function checkGrades(rows: { grade: string; from: string }[]): { grades: Grade[] } | { error: string } {
  const filled = rows.map(({ grade, from }) => ({ grade: grade.trim(), from: from.trim() })).filter(({ grade, from }) => grade || from)
  for (const { grade, from } of filled) {
    if (!grade) return { error: `Write a grade beside ${from}%.` }
    if (grade.length > 12) return { error: `Shorten the grade “${grade}” to 12 letters.` }
    if (!/^\d{1,3}$/.test(from) || Number(from) > 100) return { error: `Enter a whole number from 0 to 100 for grade ${grade}.` }
  }
  const grades = filled.map(({ grade, from }) => ({ grade, from: Number(from) })).sort((a, b) => b.from - a.from)
  if (!grades.length || grades.length > MAX_GRADES) return { error: 'Enter at least one grade.' }
  if (new Set(grades.map(({ grade }) => grade.toLowerCase())).size < grades.length) return { error: 'Two grades have the same name.' }
  if (new Set(grades.map(({ from }) => from)).size < grades.length) return { error: 'Two grades start from the same percentage.' }
  if (grades.at(-1)!.from !== 0) return { error: 'The lowest grade has to start from 0%, so that everyone gets a grade.' }
  return { grades }
}

export interface PaperInput { subject: string; max: string; date: string; start: string; end: string }
export interface PaperRow { subject: string; max: number; date: string | null; start: string | null; end: string | null }

/** `names` says what to call each subject in a message. */
export function checkPapers(papers: PaperInput[], names: Record<string, string>): { papers: PaperRow[] } | { error: string } {
  const rows: PaperRow[] = []
  for (const paper of papers) {
    const name = names[paper.subject] ?? 'a subject'
    const max = parseMark(paper.max, MAX_MARKS)
    if (!max) return { error: `Enter the maximum marks for ${name}, up to ${MAX_MARKS}.` }
    if (paper.date && !isDate(paper.date)) return { error: `Check the date of ${name}.` }
    for (const time of [paper.start, paper.end]) if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: `Check the time of ${name}.` }
    if (paper.start && !paper.date) return { error: `Choose the date of ${name}, or clear its time.` }
    if (paper.end && !paper.start) return { error: `Enter when ${name} starts, or clear its end.` }
    if (paper.end && paper.end <= paper.start) return { error: `${name} ends before it starts.` }
    const clash = rows.find((other) => paper.start && other.date === paper.date && other.start && paper.start < (other.end ?? other.start) && other.start < (paper.end || paper.start))
      ?? rows.find((other) => paper.start && other.date === paper.date && other.start === paper.start)
    if (clash) return { error: `${name} and ${names[clash.subject] ?? 'another subject'} are at the same time.` }
    rows.push({ subject: paper.subject, max, date: paper.date || null, start: paper.start || null, end: paper.end || null })
  }
  return { papers: rows }
}

/** 9:30 am from 09:30:00. */
export const clock = (time: string) => `${Number(time.slice(0, 2)) % 12 || 12}:${time.slice(3, 5)} ${Number(time.slice(0, 2)) < 12 ? 'am' : 'pm'}`

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`)
/** "3 of 6 papers need marks", for one section. */
export function describePapers(papers: { missing: number }[]): string {
  const open = papers.filter(({ missing }) => missing).length
  if (!open) return 'All marks are in'
  return `${open} of ${plural(papers.length, 'paper', 'papers')} ${open === 1 ? 'needs' : 'need'} marks`
}
export const describeMissing = (missing: number, students: number) =>
  !missing ? 'All marks are in' : missing === students ? `No marks yet, ${plural(students, 'student', 'students')}` : `${plural(missing, 'student', 'students')} left`
