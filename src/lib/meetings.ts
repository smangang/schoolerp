import { isDate, today } from './dates.ts'

export const SLOT_MINUTES = [5, 10, 15, 20, 30]

export interface MeetingInput { title: string; note: string | null; day: string; starts: string; ends: string; minutes: number; classes: string[] }

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** The start of every slot that ends in time, as HH:MM. */
export function slotTimes(starts: string, ends: string, minutes: number): string[] {
  const times: string[] = []
  for (let at = toMinutes(starts); at + minutes <= toMinutes(ends); at += minutes) times.push(`${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`)
  return times
}

/** The database checks that the day has not passed, because an old meeting can still get a new title. */
export function checkMeeting(form: FormData): { value: MeetingInput } | { error: string } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  }
  const title = text('title').replace(/\s+/g, ' '), note = text('note'), day = text('day'), starts = text('starts'), ends = text('ends'), minutes = Number(text('minutes'))
  const classes = form.getAll('classes').filter((id): id is string => typeof id === 'string')
  if (!title || title.length > 80) return { error: 'Enter a title, up to 80 letters.' }
  if (note.length > 500) return { error: 'Shorten the note to 500 letters.' }
  if (!isDate(day)) return { error: 'Choose the day.' }
  if (!TIME.test(starts) || !TIME.test(ends)) return { error: 'Enter when the meeting starts and ends.' }
  if (ends <= starts) return { error: 'The meeting ends before it starts.' }
  if (!SLOT_MINUTES.includes(minutes)) return { error: 'Choose how long each parent has.' }
  if (!slotTimes(starts, ends, minutes).length) return { error: 'The meeting is shorter than one slot.' }
  if (!classes.length) return { error: 'Tick the classes that take part.' }
  return { value: { title, note: note || null, day, starts, ends, minutes, classes } }
}

export const isOver = (day: string, now = today()) => day < now
