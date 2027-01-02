import { checkGrades, MAX_GRADES, type Grade, type MarkStatus } from './exams.ts'

/** As many as fit side by side on a report card. */
export const MAX_COUNTED = 6

/** Groups of classes with rules of their own. */
export const STAGES = {
  Lower: 'Up to Class VIII',
  Secondary: 'Classes IX and X',
  HigherSecondary: 'Classes XI and XII',
} as const
export type Stage = keyof typeof STAGES
export const isStage = (value: unknown): value is Stage => typeof value === 'string' && Object.hasOwn(STAGES, value)

type PartType = 'Theory' | 'Practical'
export interface PartPass { type: PartType; full: number; pass: number }
export interface YearRules {
  /** For a subject, and for any part without a line in part_passes. */
  pass_percent: number
  part_passes: PartPass[]
  /** Needed in the total of all subjects. Null when there is no such rule. */
  total_pass: number | null
  /** How many subjects make the total: those in `always`, then the student's best. Null means all. */
  best_of: number | null
  always: string[]
  grades: Grade[]
  show_grades: boolean
  show_total: boolean
  show_division: boolean
  show_rank: boolean
  activities: string[]
  /** Highest first. */
  scale: string[]
}

export interface CountedExam { id: string; name: string; term: string; weight: number }
/** `key` is the name in small letters. A subject and its practical share it, and are two parts here. */
export interface YearSubject { key: string; name: string; parts: { subject_id: string; type: PartType; full: number; pass: number }[] }
/** A null status is a mark that was never entered. */
export interface YearMark { status: MarkStatus | null; marks: number | null; max: number }
/** Null totals are those of an exempt subject. An exam the student did not take is left out. */
export interface SubjectLine {
  total: number | null
  full: number | null
  passed: boolean
  counted: boolean
  missing: boolean
  parts: Record<string, { marks: number | null; exams: Record<string, YearMark> }>
}
/** One student's year, worked out by the database. */
export interface YearRow {
  id: string
  full_name: string
  admission_no: string
  roll_no: number | null
  dob: string | null
  guardian_name: string | null
  photo_path: string | null
  subjects: Record<string, SubjectLine>
  totals: Record<string, { total: number; maximum: number }>
  total: number | null
  full: number | null
  /** The total in percent, cut to two decimals. */
  score: number | null
  missing: number
  passed: boolean
  rank: number | null
  class_size: number
  came: number
  days: number
  remark: string | null
  activities: Record<string, string>
  next: { class: string; stays: boolean } | null
}
export interface YearResults { stage: Stage; rules: YearRules; exams: CountedExam[]; subjects: YearSubject[]; students: YearRow[] }
export interface YearSettings { signed: boolean; published_at: string | null; signature: { path: string; name: string | null } | null }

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

export const MAX_PART_PASSES = 10
export const MAX_ACTIVITIES = 8

/** The rules of one group as typed. Its fields are named "<stage>-<field>". */
export function readRules(stage: Stage, text: (name: string) => string, always: string[]): { rules: YearRules } | { error: string } {
  const field = (name: string) => text(`${stage}-${name}`).trim()
  const fail = (error: string) => ({ error: `${STAGES[stage]}: ${error}` })
  const whole = (value: string, low: number, high: number) => /^\d{1,4}$/.test(value) && Number(value) >= low && Number(value) <= high
  const pass = field('pass'), total = field('total'), best = field('best')
  if (!whole(pass, 0, 100)) return fail('enter the pass mark of a subject as a whole number from 0 to 100.')
  if (total && !whole(total, 0, 100)) return fail('enter the pass mark of the total as a whole number from 0 to 100, or leave it empty.')
  if (best && !whole(best, 1, 20)) return fail('enter how many subjects count as a whole number, or leave it empty.')
  const part_passes: PartPass[] = []
  for (let i = 0; i < MAX_PART_PASSES; i++) {
    const full = field(`full-${i}`), least = field(`least-${i}`), type = field(`type-${i}`) === 'Practical' ? 'Practical' : 'Theory'
    if (!full && !least) continue
    if (!whole(full, 1, 1000) || !whole(least, 0, Number(full))) return fail('each line of pass marks needs the full marks, and a pass mark that is not above them.')
    if (part_passes.some((other) => other.type === type && other.full === Number(full))) return fail(`there are two pass marks for ${full} marks of ${type === 'Theory' ? 'theory' : 'practical'}.`)
    part_passes.push({ type, full: Number(full), pass: Number(least) })
  }
  const grading = checkGrades(Array.from({ length: MAX_GRADES }, (_, i) => ({ grade: field(`grade-${i}`), from: field(`from-${i}`) })))
  if ('error' in grading) return fail(grading.error)
  const list = (name: string, split: RegExp) => [...new Set(field(name).split(split).map((item) => item.trim().replace(/\s+/g, ' ')).filter(Boolean))]
  const activities = list('activities', /\n/), scale = list('scale', /[,\n]/)
  if (activities.length > MAX_ACTIVITIES || activities.some((area) => area.length > 60)) return fail(`up to ${MAX_ACTIVITIES} activities fit on the card, each with up to 60 letters.`)
  if (activities.length && !scale.length) return fail('write the grades for activities, such as A+, A, B.')
  if (scale.length > 10 || scale.some((grade) => grade.length > 12)) return fail('up to 10 grades for activities, each with up to 12 letters.')
  const on = (name: string) => field(name) === 'on'
  return { rules: {
    pass_percent: Number(pass), part_passes, total_pass: total ? Number(total) : null, best_of: best ? Number(best) : null, always: best ? always : [], grades: grading.grades,
    show_grades: on('show_grades'), show_total: on('show_total'), show_division: on('show_division'), show_rank: on('show_rank'), activities, scale,
  } }
}

/** "41", "Ab" or a dash when the student did not take that exam. */
export function showYearMark(mark: YearMark | undefined): string {
  if (!mark) return '–'
  if (mark.status === null) return '?'
  return mark.status === 'Marked' ? String(mark.marks) : mark.status === 'Absent' ? 'Ab' : 'Ex'
}

type Judged = Pick<YearRow, 'missing' | 'full' | 'passed'>
export const yearOutcome = ({ missing, full, passed }: Judged) =>
  missing ? 'Incomplete' : full === null ? 'Exempt' : passed ? 'Passed' : 'Not passed'

/** As the Council of Higher Secondary Education, Manipur gives them, from the total in percent. */
export const DIVISIONS = [{ name: 'Distinction', from: 80 }, { name: 'First division', from: 60 }, { name: 'Second division', from: 45 }, { name: 'Third division', from: 33 }]
export const division = (row: Judged & Pick<YearRow, 'score'>): string | null =>
  yearOutcome(row) === 'Passed' ? DIVISIONS.find(({ from }) => row.score! >= from)?.name ?? null : null

/** Letter marks are for this much of a subject. */
export const LETTER = 80
export const hasLetter = ({ total, full, passed }: Pick<SubjectLine, 'total' | 'full' | 'passed'>) => passed && full !== null && total! * 100 >= LETTER * full

/** Percent of a subject, cut and not rounded, for its grade. */
export const subjectPercent = ({ total, full }: Pick<SubjectLine, 'total' | 'full'>) => (full ? Math.floor((total! * 10_000) / full) / 100 : null)

export const nextClass = ({ next }: Pick<YearRow, 'next'>) => next && (next.stays ? `Stays in ${next.class}` : `Promoted to ${next.class}`)

/** What a student needs to pass, in a sentence or two. */
export function passRule({ pass_percent, total_pass, best_of, always }: YearRules, parts: { type: PartType; full: number; pass: number }[]): string {
  const marks = (type: PartType) => [...new Map(parts.filter((part) => part.type === type).map(({ full, pass }) => [full, `${pass} of ${full}`])).entries()].sort(([a], [b]) => b - a).map(([, text]) => text).join(', ')
  const theory = marks('Theory'), practical = marks('Practical')
  const each = practical ? [theory && `${theory} in theory`, `${practical} in practical or internal marks`].filter(Boolean).join(' and ') : ''
  return [
    `To pass: ${[each, `${pass_percent}% in each subject`, total_pass !== null && `${total_pass}% in total`].filter(Boolean).join(', ')}.`,
    best_of !== null && `The total is made of ${always.length ? `${always.join(', ')} and the best others, ${best_of} subjects in all` : `the best ${best_of} subjects`}.`,
  ].filter(Boolean).join(' ')
}
