import { isDate, today } from './dates.ts'

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Excused'] as const
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

/** `short` fits a phone and the month table. Late and leave both start with L, so neither is just "L". */
export const ATTENDANCE_LABEL: Record<AttendanceStatus, { label: string; short: string; letter: string }> = {
  Present: { label: 'Present', short: 'P', letter: 'P' },
  Absent: { label: 'Absent', short: 'A', letter: 'A' },
  Late: { label: 'Late', short: 'Late', letter: 'Lt' },
  Excused: { label: 'Leave', short: 'Leave', letter: 'Lv' },
}

/** How many days back a teacher can mark or correct. The database enforces the same. */
export const TEACHER_DAYS = 7

const shift = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** The day asked for in the address, or today when there is none, it is not a date or it has not come yet. */
export const pickDay = (value: unknown, now = today()) => (typeof value === 'string' && isDate(value) && value <= now ? value : now)
/** The month asked for, as YYYY-MM, with the same rules. */
export const pickMonth = (value: unknown, now = today()) =>
  typeof value === 'string' && isDate(`${value}-01`) && value <= now.slice(0, 7) ? value : now.slice(0, 7)

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

export const isSunday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() === 0

/** Every date of a month. */
export function daysOf(month: string): string[] {
  const days: string[] = []
  for (let day = `${month}-01`; day.startsWith(month); day = shift(day, 1)) days.push(day)
  return days
}

export function canMark(role: string | null | undefined, day: string, now = today()): boolean {
  if (day > now) return false
  return role === 'super_admin' || (role === 'teacher' && day >= shift(now, -TEACHER_DAYS))
}

/** Late counts as attended and leave does not. The percentage is null when no day was marked. */
export function attended(statuses: AttendanceStatus[]) {
  const came = statuses.filter((status) => status === 'Present' || status === 'Late').length
  return { came, days: statuses.length, percent: statuses.length ? Math.round((came / statuses.length) * 100) : null }
}

/** "36 present, 2 absent, 1 late", leaving out what nobody has. */
export function describeCounts(counts: Record<AttendanceStatus, number>): string {
  return ATTENDANCE_STATUSES.filter((status) => counts[status] || status === 'Present')
    .map((status) => `${counts[status]} ${status === 'Excused' ? 'on leave' : ATTENDANCE_LABEL[status].label.toLowerCase()}`).join(', ')
}
