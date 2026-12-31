/** Where someone goes: '' the usual way, 'stay', 'leave' or '<class>|<section>', whose section may be empty. */
export type Choice = string

export interface PlanSection { class_id: string; section_id: string | null; name: string; students: number; own: number; choice: Choice | null }
export interface PlanInto { name: string; section_id: string | null; capacity: number | null; students: number; staying: number }
export interface Plan {
  sections: PlanSection[]
  into: PlanInto[]
  up: number
  stay: number
  leave: number
  recent: number
  exams: string[]
  report_open: boolean
  bills: number
  backup_at: string | null
}
export interface NextYear {
  year: { id: string; name: string; end_date: string } | null
  next: { id: string; name: string; start_date: string } | null
  plan: Plan | null
  last: { from: string; to: string; moved_at: string; can_undo: boolean; problem: string | null; up: number; stay: number; leave: number } | null
}
export interface PlanStudent { id: string; full_name: string; admission_no: string; roll_no: number | null; added: string | null; from: string; to: string | null; leaves: boolean; stays: boolean; own: boolean }

const UUID = '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const CHOICE = new RegExp(`^(|stay|leave|${UUID}\\|(${UUID})?)$`)
export const isChoice = (text: unknown): text is Choice => typeof text === 'string' && CHOICE.test(text)

const students = (count: number) => (count === 1 ? '1 student' : `${count} students`)

/** "412 students move up, 3 stay in their class and 38 leave the school." Parts with nobody are left out. */
export function describeMove({ up, stay, leave }: { up: number; stay: number; leave: number }, done = false): string {
  const verb = (count: number, one: string, many: string, past: string) => (done ? past : count === 1 ? one : many)
  const parts = ([
    [up, `${verb(up, 'moves', 'move', 'moved')} up`],
    [stay, `${verb(stay, 'stays', 'stay', 'stayed')} in the same class`],
    [leave, `${verb(leave, 'leaves', 'leave', 'left')} the school`],
  ] as [number, string][]).filter(([count]) => count)
  if (!parts.length) return done ? 'There were no students to move.' : 'There are no students to move.'
  const said = parts.map(([count, what], i) => `${i ? count : students(count)} ${what}`)
  return `${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}.`
}

/** What a student does, for the list. */
export const describePlace = ({ to, leaves, stays }: Pick<PlanStudent, 'to' | 'leaves' | 'stays'>) => (leaves ? 'Leaves the school' : stays ? `Stays in ${to}` : `Goes to ${to}`)
