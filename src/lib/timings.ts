import { clock } from './exams.ts'
import { checkPeriods, COMMON_DAY, MAX_PERIODS, type PeriodTime } from './timetable.ts'

/** One set of school timings. It is used from its date every year, until the date of the next set. Times are "09:00". */
export interface Timing {
  name: string
  from_month: number
  from_day: number
  day_start: string
  day_end: string
  periods: PeriodTime[]
}

export const MAX_TIMINGS = 4
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const

/** What the form starts from when a school has saved none. */
export const firstTimings = (periods: PeriodTime[] = COMMON_DAY): Timing[] => ([['Summer', 3], ['Winter', 11]] as const)
  .map(([name, from_month]) => ({ name, from_month, from_day: 1, day_start: periods[0].start, day_end: periods.at(-1)!.end, periods }))

const place = ({ from_month, from_day }: Pick<Timing, 'from_month' | 'from_day'>) => from_month * 100 + from_day
const inOrder = (timings: Timing[]) => [...timings].sort((a, b) => place(a) - place(b))

/** The set used on a day. Before the first date of a year, the last set of the year before still runs. The database has the same rule in periods_on. */
export function timingOn(timings: Timing[], day: string): Timing | null {
  const now = Number(day.slice(5, 7)) * 100 + Number(day.slice(8, 10)), sorted = inOrder(timings)
  return sorted.findLast((timing) => place(timing) <= now) ?? sorted.at(-1) ?? null
}

/** The set that follows the one used on a day, or null when there is only one. */
export function timingAfter(timings: Timing[], day: string): Timing | null {
  const sorted = inOrder(timings), now = timingOn(sorted, day)
  return now && sorted.length > 1 ? sorted[(sorted.indexOf(now) + 1) % sorted.length] : null
}

export const startOf = ({ from_month, from_day }: Pick<Timing, 'from_month' | 'from_day'>) => `${from_day} ${MONTHS[from_month - 1]}`
/** "9:00 am to 2:50 pm" */
export const hoursOf = ({ day_start, day_end }: Pick<Timing, 'day_start' | 'day_end'>) => `${clock(day_start)} to ${clock(day_end)}`

/** For staff without hours of their own. */
export function schoolHours(timings: Timing[], day: string): string | null {
  const now = timingOn(timings, day)
  return now && `${hoursOf(now)} (school timings)`
}

/** The hours for the public: one line when they are the same all year, and a line for each set when not. */
export function publicHours(timings: Timing[]): string[] {
  const sorted = inOrder(timings)
  if (new Set(sorted.map(hoursOf)).size === 1) return [hoursOf(sorted[0])]
  return sorted.map((timing) => `${timing.name}, from ${startOf(timing)}: ${hoursOf(timing)}`)
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** The first thing wrong with the sets, or null. */
export function checkTimings(timings: Timing[]): string | null {
  if (!timings.length || timings.length > MAX_TIMINGS) return `Keep between 1 and ${MAX_TIMINGS} sets of timings.`
  const names = new Set<string>(), dates = new Set<number>()
  for (const timing of timings) {
    const name = timing.name.trim()
    if (!name || name.length > 40) return 'Give every set a name of up to 40 letters.'
    if (names.has(name.toLowerCase())) return `Two sets are called ${name}.`
    names.add(name.toLowerCase())
    const { from_month: month, from_day: day } = timing
    // The day before the first of the next month is the last one. 2000 was a leap year.
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > new Date(Date.UTC(2000, month, 0)).getUTCDate()) return `${name}: choose a date that exists.`
    if (dates.has(place(timing))) return `Two sets start on ${startOf(timing)}.`
    dates.add(place(timing))
    if (!TIME.test(timing.day_start) || !TIME.test(timing.day_end)) return `${name}: enter when the school starts and ends.`
    if (timing.day_end <= timing.day_start) return `${name}: the school ends before it starts.`
    const problem = checkPeriods(timing.periods)
    if (problem) return `${name}: ${problem}`
    if (timing.periods.length !== timings[0].periods.length) return 'Every set needs the same number of periods.'
    if (timing.periods[0].start < timing.day_start) return `${name}: period 1 starts before the school does.`
    if (timing.periods.at(-1)!.end > timing.day_end) return `${name}: the last period ends after the school does.`
  }
  return null
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export interface Plan { start: string; length: number; breakAfter: number; breakLength: number }

/** Works out the times of all periods from the first one. Null when they do not fit in a day. */
export function planPeriods({ start, length, breakAfter, breakLength }: Plan, count: number): PeriodTime[] | null {
  if (!TIME.test(start) || ![length, breakAfter, breakLength].every(Number.isInteger) || length < 1 || breakAfter < 0 || breakLength < 0 || count < 1 || count > MAX_PERIODS) return null
  const text = (at: number) => `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
  const starts = Array.from({ length: count }, (_, i) => minutes(start) + i * length + (breakAfter && i >= breakAfter ? breakLength : 0))
  return starts.at(-1)! + length < 24 * 60 ? starts.map((at) => ({ start: text(at), end: text(at + length) })) : null
}

/** The plan that a list of periods seems to follow, to start the boxes from. */
export function planOf(periods: PeriodTime[]): Plan {
  const gap = periods.findIndex(({ start }, i) => i > 0 && start > periods[i - 1].end)
  return {
    start: periods[0].start, length: minutes(periods[0].end) - minutes(periods[0].start),
    breakAfter: Math.max(gap, 0), breakLength: gap > 0 ? minutes(periods[gap].start) - minutes(periods[gap - 1].end) : 0,
  }
}
