import { isSunday } from './attendance.ts'
import { isDate, today } from './dates.ts'
import { holidayOn, type Holiday } from './holidays.ts'
import { addDays } from './homework.ts'

export const LEAVE_KINDS = ['Casual', 'Medical', 'Earned', 'Duty', 'Unpaid', 'Other'] as const
export type LeaveKind = (typeof LEAVE_KINDS)[number]
export const KIND_LABEL: Record<LeaveKind, string> = { Casual: 'Casual leave', Medical: 'Medical leave', Earned: 'Earned leave', Duty: 'On duty elsewhere', Unpaid: 'Leave without pay', Other: 'Other leave' }
export type LeaveStatus = 'Pending' | 'Approved' | 'Declined' | 'Withdrawn'

/** The database has the same limits. */
export const DAYS_BACK = 30
export const DAYS_AHEAD = 366
export const LONGEST = 180

export interface LeaveInput { kind: LeaveKind; starts: string; ends: string; half: boolean; reason: string }
export type Span = { starts: string; ends: string; half_day: boolean }

export function checkLeave(form: FormData, now = today(), holidays: Holiday[] = []): { value: LeaveInput } | { error: string } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  }
  const kind = LEAVE_KINDS.find((one) => one === text('kind'))
  const starts = text('starts'), ends = text('ends') || starts, half = form.get('half') === 'on', reason = text('reason')
  if (!kind) return { error: 'Choose the kind of leave.' }
  if (!isDate(starts)) return { error: 'Choose the first day.' }
  if (!isDate(ends)) return { error: 'Check the last day.' }
  if (ends < starts) return { error: 'The last day is before the first day.' }
  if (starts < addDays(now, -DAYS_BACK)) return { error: `The first day is more than ${DAYS_BACK} days ago. Ask the super admin.` }
  if (starts > addDays(now, DAYS_AHEAD)) return { error: 'The first day is more than a year away.' }
  if (ends > addDays(starts, LONGEST)) return { error: `One request covers up to ${LONGEST} days.` }
  if (half && ends !== starts) return { error: 'Half a day is for one day only. Clear the last day, or ask for whole days.' }
  if (!leaveDays({ starts, ends, half_day: half }, starts, ends, holidays)) return { error: 'These days are only Sundays or holidays.' }
  if (!reason) return { error: 'Write the reason.' }
  if (reason.length > 500) return { error: 'Shorten the reason to 500 letters.' }
  return { value: { kind, starts, ends, half, reason } }
}

/** The dates of a leave without Sundays and `holidays`, cut to `from` and `to` when given. */
export function workingDates({ starts, ends }: Omit<Span, 'half_day'>, from = starts, to = ends, holidays: Holiday[] = []): string[] {
  const dates: string[] = []
  for (let day = starts > from ? starts : from; day <= ends && day <= to; day = addDays(day, 1)) if (!isSunday(day) && !holidayOn(holidays, day)) dates.push(day)
  return dates
}

/** Days of leave. Sundays and holidays of the staff do not count. */
export const leaveDays = (span: Span, from?: string, to?: string, holidays: Holiday[] = []) =>
  workingDates(span, from, to, holidays.filter(({ staff_off }) => staff_off)).length * (span.half_day ? 0.5 : 1)

export const describeDays = (days: number) => (days === 0.5 ? 'half a day' : days === 1 ? '1 day' : `${days} days`)

const DAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const show = (day: string) => DAY.format(new Date(`${day}T00:00:00Z`))
export const describeSpan = ({ starts, ends }: Omit<Span, 'half_day'>) => (starts === ends ? show(starts) : `${show(starts)} to ${show(ends)}`)

/** Monday is 1, as in the timetable. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7
