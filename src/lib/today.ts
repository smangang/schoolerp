import { formatDate } from './dates.ts'
import { addDays } from './homework.ts'

/** How far ahead the summary looks. */
export const DAYS_AHEAD = 14

export interface Register { section_id: string; class_name: string; section_name: string; students: number; present: number; absent: number; late: number; excused: number }

/** The registers of one day added up. `share` is the percentage in school of everyone marked, or null before the first mark. */
export function addRegisters(rows: Register[]) {
  const total = (of: (row: Register) => number) => rows.reduce((all, row) => all + of(row), 0)
  const present = total((row) => row.present), late = total((row) => row.late), absent = total((row) => row.absent), excused = total((row) => row.excused)
  const marked = present + late + absent + excused
  const unmarked = rows.filter((row) => row.students && !(row.present + row.late + row.absent + row.excused))
  // Rounded down, so that 100% means everyone.
  return { present, late, absent, excused, marked, unmarked, share: marked ? Math.floor(((present + late) / marked) * 100) : null }
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export interface Coming { day: string; text: string; href: string }

/** One line for each exam with papers ahead, at its next paper. */
export function examsAhead(papers: { paper_date: string; exams: { id: string; name: string } }[]): Coming[] {
  const exams = new Map<string, { name: string; first: string; last: string }>()
  for (const { paper_date, exams: { id, name } } of papers) {
    const known = exams.get(id)
    exams.set(id, { name, first: known && known.first < paper_date ? known.first : paper_date, last: known && known.last > paper_date ? known.last : paper_date })
  }
  return [...exams].map(([id, { name, first, last }]) => ({ day: first, text: first === last ? `${name}, exam` : `${name}, exams until ${formatDate(last)}`, href: `/exams/${id}` }))
}

const DAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
export const dayLabel = (day: string, now: string) => (day === now ? 'Today' : day === addDays(now, 1) ? 'Tomorrow' : DAY.format(new Date(`${day}T00:00:00Z`)))
