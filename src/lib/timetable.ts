export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const MAX_PERIODS = 12

export interface PeriodTime { start: string; end: string }
export interface Period { period_no: number; start_time: string; end_time: string }

/** A lesson with its names, as the timetable_week function returns it. */
export interface NamedLesson {
  day: number
  period: number
  section_id: string
  section: string
  subject_id: string
  subject: string
  teacher_id: string
  teacher: string
  teacher_left: boolean
  room: string | null
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const clock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

/** "13:20:00" as "1:20". School hours need no am or pm. */
export const shortTime = (time: string) => `${Number(time.slice(0, 2)) % 12 || 12}:${time.slice(3, 5)}`

/** A common school day to start from: 8 periods of 40 minutes with a break after the fourth. */
export const COMMON_DAY: PeriodTime[] = Array.from({ length: 8 }, (_, i) => {
  const start = 9 * 60 + i * 40 + (i >= 4 ? 30 : 0)
  return { start: clock(start), end: clock(start + 40) }
})

/** The next period starts when the last one ends and is as long. Null when the day is full. */
export function nextPeriod(periods: PeriodTime[]): PeriodTime | null {
  const last = periods.at(-1)
  if (!last) return COMMON_DAY[0]
  const end = minutes(last.end) + (minutes(last.end) - minutes(last.start))
  return periods.length < MAX_PERIODS && end < 24 * 60 && end > minutes(last.end) ? { start: last.end, end: clock(end) } : null
}

/** The first thing wrong with the list, or null. */
export function checkPeriods(periods: PeriodTime[]): string | null {
  if (!periods.length) return 'Add at least one period.'
  if (periods.length > MAX_PERIODS) return `There can be up to ${MAX_PERIODS} periods.`
  for (const [i, { start, end }] of periods.entries()) {
    if (![start, end].every((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return `Enter both times of period ${i + 1}.`
    if (end <= start) return `Period ${i + 1} ends before it starts.`
    if (i && start < periods[i - 1].end) return `Period ${i + 1} starts before period ${i} ends.`
  }
  return null
}

/** Periods with the gaps between them as breaks. */
export function withBreaks(periods: Period[]): ({ period: Period } | { from: string; to: string })[] {
  return periods.flatMap((period, i) => {
    const before = periods[i - 1]
    return before && before.end_time < period.start_time ? [{ from: before.end_time, to: period.start_time }, { period }] : [{ period }]
  })
}

/** 1 for Monday to 7 for Sunday, from a date such as 2026-12-31. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7

// Building a week ------------------------------------------------------------

export interface Lesson { subject_id: string; teacher_id: string; room: string | null }
/** The lessons of one section by "<day> <period>". */
export type Week = Record<string, Lesson>
export const slot = (day: number, period: number) => `${day} ${period}`

export interface Taken { day: number; period: number; teacher_id: string; room: string | null; section: string }
/** Where other sections keep a teacher or room, by "<slot> <teacher or room>". */
export type Busy = Map<string, string>

const roomKey = (room: string) => `room ${room.trim().toLowerCase()}`
export function busyMap(taken: Taken[]): Busy {
  const busy: Busy = new Map()
  for (const { day, period, teacher_id, room, section } of taken) {
    busy.set(`${slot(day, period)} ${teacher_id}`, section)
    if (room) busy.set(`${slot(day, period)} ${roomKey(room)}`, section)
  }
  return busy
}

/** Why a lesson cannot go in a slot, or null when it can. */
export function clash(busy: Busy, at: string, lesson: Pick<Lesson, 'teacher_id' | 'room'>): { what: 'teacher' | 'room'; section: string } | null {
  const teacher = busy.get(`${at} ${lesson.teacher_id}`)
  if (teacher) return { what: 'teacher', section: teacher }
  const room = lesson.room?.trim() ? busy.get(`${at} ${roomKey(lesson.room)}`) : undefined
  return room ? { what: 'room', section: room } : null
}

/** Makes every other day like one day. A lesson that would clash is left out, and that slot keeps what it had. */
export function copyDay(week: Week, from: number, periods: number[], busy: Busy): { week: Week; skipped: number } {
  const next = { ...week }
  let skipped = 0
  for (const day of DAYS.map((_, i) => i + 1).filter((other) => other !== from)) {
    for (const period of periods) {
      const lesson = week[slot(from, period)]
      const at = slot(day, period)
      if (!lesson) delete next[at]
      else if (clash(busy, at, lesson)) skipped += 1
      else next[at] = lesson
    }
  }
  return { week: next, skipped }
}

/** Gives every lesson of a subject to one teacher and room, where they are free. */
export function reassign(week: Week, lesson: Lesson, busy: Busy): { week: Week; skipped: number } {
  let skipped = 0
  const entries = Object.entries(week).map(([at, old]) => {
    if (old.subject_id !== lesson.subject_id) return [at, old]
    if (clash(busy, at, lesson)) { skipped += 1; return [at, old] }
    return [at, lesson]
  })
  return { week: Object.fromEntries(entries), skipped }
}

export const sameLesson = (a: Lesson | undefined, b: Lesson | undefined) =>
  a?.subject_id === b?.subject_id && a?.teacher_id === b?.teacher_id && (a?.room ?? null) === (b?.room ?? null)
export const sameWeek = (a: Week, b: Week) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((at) => sameLesson(a[at], b[at]))
