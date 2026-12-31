import { isDate } from './dates.ts'
import { addDays } from './homework.ts'

export interface Holiday { id: string; name: string; starts: string; ends: string; staff_off: boolean }

/** The database has the same limit. */
export const LONGEST_HOLIDAY = 120

export function checkHoliday(form: FormData): { value: Omit<Holiday, 'id'> } | { error: string } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  }
  const name = text('name'), starts = text('starts'), ends = text('ends') || starts
  if (!name || name.length > 80) return { error: 'Enter a name, up to 80 letters.' }
  if (!isDate(starts) || starts < '2000-01-01') return { error: 'Choose the first day.' }
  if (!isDate(ends)) return { error: 'Check the last day.' }
  if (ends < starts) return { error: 'The last day is before the first day.' }
  if (ends > addDays(starts, LONGEST_HOLIDAY)) return { error: `One holiday can last up to ${LONGEST_HOLIDAY} days. Check the year of the last day.` }
  return { value: { name, starts, ends, staff_off: form.get('staff_works') !== 'on' } }
}

export const holidayOn = (holidays: Holiday[], day: string) => holidays.find(({ starts, ends }) => starts <= day && day <= ends)

/** Those that are not over, the next one first. */
export const comingHolidays = (holidays: Holiday[], now: string) => holidays.filter(({ ends }) => ends >= now).sort((a, b) => a.starts.localeCompare(b.starts))

const DAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const show = (day: string) => DAY.format(new Date(`${day}T00:00:00Z`))
export const holidayDays = ({ starts, ends }: Pick<Holiday, 'starts' | 'ends'>) => (starts === ends ? show(starts) : `${show(starts)} to ${show(ends)}`)
