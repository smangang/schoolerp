import { isDate, today } from './dates.ts'
import type { StaffKind } from './payroll.ts'

export const EDUCATION = ['ClassX', 'ClassXII', 'Diploma', 'Graduate', 'Postgraduate', 'TeachingDegree', 'Doctorate', 'EligibilityTest', 'Training'] as const
export type EducationLevel = (typeof EDUCATION)[number]
export const EDUCATION_LABEL: Record<EducationLevel, string> = {
  ClassX: 'Class X', ClassXII: 'Class XII', Diploma: 'Diploma', Graduate: 'Graduate degree', Postgraduate: 'Postgraduate degree', TeachingDegree: 'Teaching degree (B.Ed., D.El.Ed.)', Doctorate: 'M.Phil. or Ph.D.',
  EligibilityTest: 'Eligibility test (TET, CTET, NET)', Training: 'Training or short course',
}
export interface Education { id: string; level: EducationLevel; name: string; subjects: string | null; institute: string | null; year: number | null; result: string | null; number: string | null; file_paths: string[] }
export interface Job { id: string; employer: string; job_title: string; starts: string; ends: string; teaching: boolean; detail: string | null; file_paths: string[] }

export const DOCUMENTS = ['Photo', 'Aadhaar', 'Pan', 'Degree', 'Eligibility', 'Experience', 'Appointment', 'Police', 'Medical', 'Licence', 'Bank', 'Other'] as const
export type DocumentKind = (typeof DOCUMENTS)[number]
export const DOCUMENT_LABEL: Record<DocumentKind, string> = {
  Photo: 'Passport photo', Aadhaar: 'Aadhaar card', Pan: 'PAN card', Degree: 'Degree or marksheet', Eligibility: 'TET or CTET certificate', Experience: 'Experience or relieving letter',
  Appointment: 'Appointment letter or contract', Police: 'Police verification', Medical: 'Medical certificate', Licence: 'Driving licence', Bank: 'Bank passbook or cheque', Other: 'Something else',
}
export interface StaffDocument { id: string; kind: DocumentKind; title: string | null; number: string | null; valid_until: string | null; file_paths: string[] }

/** What a staff file may be. The store has the same limits. */
export const PAPER_RULES = { mimes: ['image/jpeg', 'image/png', 'application/pdf'], types: 'JPG, PNG or PDF', bytes: 1024 * 1024 }
export const PAPER_HINT = 'JPG, PNG or PDF, up to 1 MB each. Photos are made smaller by themselves.'

/** What is attached to a qualification and to an earlier job. At least one of the two is needed. */
export const PAPERS = {
  staff_education: { certificate: 'Certificate', marksheet: 'Marksheet' },
  staff_jobs: { letter: 'Experience letter', certificate: 'Certificate' },
} as const
export type PaperTable = keyof typeof PAPERS
/** The name of a file starts with what it is. */
export const papersOf = (paths: string[], slot: string) => paths.filter((path) => path.split('/').pop()!.startsWith(`${slot}-`))
/** "Certificate", "Marksheet 1", "Marksheet 2". */
export function paperLabels(table: PaperTable, paths: string[]): { name: string; label: string }[] {
  const slots: [string, string][] = Object.entries(PAPERS[table])
  const named = slots.flatMap(([slot, label]) => papersOf(paths, slot).map((path, i, all) => ({ name: path.split('/').pop()!, label: all.length > 1 ? `${label} ${i + 1}` : label })))
  const rest = paths.filter((path) => !slots.some(([slot]) => papersOf([path], slot).length))
  return [...named, ...rest.map((path) => ({ name: path.split('/').pop()!, label: 'File' }))]
}

const reader = (form: FormData) => (key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}
const tooLong = (text: (key: string) => string, limits: [string, number, string][]) => {
  const long = limits.find(([key, most]) => text(key).length > most)
  return long ? `Shorten the ${long[2]} to ${long[1]} letters.` : null
}

export function checkEducation(form: FormData, now = today()): { value: Omit<Education, 'id' | 'file_paths'> } | { error: string } {
  const text = reader(form), level = EDUCATION.find((one) => one === text('level')), year = text('year')
  if (!level) return { error: 'Choose what kind of qualification it is.' }
  // Class X and Class XII say it all already.
  const name = text('name') || (level === 'ClassX' || level === 'ClassXII' ? EDUCATION_LABEL[level] : '')
  if (!name) return { error: 'Write the name of the degree, test or course.' }
  if (year && (!/^\d{4}$/.test(year) || Number(year) < 1940 || Number(year) > Number(now.slice(0, 4)))) return { error: 'Check the year of passing.' }
  const long = tooLong(text, [['name', 120, 'name'], ['subjects', 200, 'subjects'], ['institute', 200, 'college or board'], ['result', 40, 'result'], ['number', 60, 'certificate number']])
  if (long) return { error: long }
  return { value: { level, name, subjects: text('subjects') || null, institute: text('institute') || null, year: year ? Number(year) : null, result: text('result') || null, number: text('number') || null } }
}

export function checkJob(form: FormData, now = today()): { value: Omit<Job, 'id' | 'file_paths'> } | { error: string } {
  const text = reader(form), employer = text('employer'), job_title = text('job_title'), starts = text('starts'), ends = text('ends')
  if (!employer) return { error: 'Write the name of the school or employer.' }
  if (!job_title) return { error: 'Write what the job was.' }
  if (!isDate(starts) || starts < '1940-01-01') return { error: 'Check the first day.' }
  if (!isDate(ends) || ends < starts || ends > now) return { error: 'Check the last day. It comes after the first day and not in the future.' }
  const long = tooLong(text, [['employer', 200, 'name of the employer'], ['job_title', 80, 'job'], ['detail', 300, 'classes and subjects']])
  if (long) return { error: long }
  return { value: { employer, job_title, starts, ends, teaching: form.get('teaching') === 'on', detail: text('detail') || null } }
}

export function checkDocument(form: FormData): { value: Omit<StaffDocument, 'id' | 'file_paths'> } | { error: string } {
  const text = reader(form), kind = DOCUMENTS.find((one) => one === text('kind')), title = text('title'), number = text('number'), valid_until = text('valid_until')
  if (!kind) return { error: 'Choose what the document is.' }
  if (kind === 'Other' && !title) return { error: 'Write what the document is.' }
  if (kind === 'Aadhaar' && number && !/^\d{4}$/.test(number)) return { error: 'Enter only the last 4 digits of the Aadhaar number.' }
  if (valid_until && (!isDate(valid_until) || valid_until < '1990-01-01' || valid_until > '2100-01-01')) return { error: 'Check the day until which it is valid.' }
  const long = tooLong(text, [['title', 120, 'name'], ['number', 60, 'number']])
  if (long) return { error: long }
  return { value: { kind, title: title || null, number: number || null, valid_until: valid_until || null } }
}

/** The kinds of document offered for someone. Degrees, tests and experience letters have a place of their own, but a kind that is already in use is always there. */
export const documentKinds = (kind: StaffKind, used?: DocumentKind) =>
  DOCUMENTS.filter((one) => one === used || (!['Degree', 'Eligibility', 'Experience'].includes(one) && (kind !== 'Teaching' || one !== 'Licence')))

/** How a document stands on a day: run out, within its last 30 days, or nothing to say. */
export function validity(valid_until: string | null, now = today()): 'over' | 'soon' | null {
  if (!valid_until) return null
  if (valid_until < now) return 'over'
  return Date.parse(valid_until) - Date.parse(now) <= 30 * 86_400_000 ? 'soon' : null
}

/** Whole months covered by the periods together. Days that two of them share count once. */
export function monthsWorked(periods: { starts: string; ends: string }[]): number {
  let days = 0, reached = -Infinity
  for (const { starts, ends } of [...periods].sort((a, b) => a.starts.localeCompare(b.starts))) {
    const from = Math.max(Date.parse(starts) / 86_400_000, reached), to = Date.parse(ends) / 86_400_000 + 1
    if (to > from) { days += to - from; reached = to }
  }
  return Math.round(days / 30.4375)
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
/** "3 years 2 months" */
export const spell = (months: number) => (months < 1 ? 'less than a month' : [months >= 12 && count(Math.floor(months / 12), 'year'), months % 12 > 0 && count(months % 12, 'month')].filter(Boolean).join(' '))

/** Time worked elsewhere before, and here until today or the last day. For teachers only teaching counts elsewhere. */
export function experience(person: { kind: StaffKind; joined_on: string; left_on: string | null }, jobs: Pick<Job, 'starts' | 'ends' | 'teaching'>[], now = today()): { total: number; here: number } {
  const ends = person.left_on && person.left_on < now ? person.left_on : now
  const here = person.joined_on <= ends ? [{ starts: person.joined_on, ends }] : []
  return { here: monthsWorked(here), total: monthsWorked([...here, ...jobs.filter(({ teaching }) => teaching || person.kind !== 'Teaching')]) }
}
