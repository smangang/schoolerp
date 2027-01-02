import { monthName, yearMonths } from './fees.ts'
import type { Holiday } from './holidays.ts'
import { addDays } from './homework.ts'

export interface CalendarYear { id: string; name: string; start_date: string; end_date: string }

/** The holidays that touch the year, the first one first. */
export const holidaysOf = (holidays: Holiday[], { start_date, end_date }: CalendarYear) =>
  holidays.filter(({ starts, ends }) => starts <= end_date && ends >= start_date).sort((a, b) => a.starts.localeCompare(b.starts))

/** The years a calendar can be made for: not over yet, and with holidays. The current one first. */
export const calendarYears = <T extends CalendarYear>(years: T[], holidays: Holiday[], now: string): T[] =>
  years.filter((year) => year.end_date >= now && holidaysOf(holidays, year).length).sort((a, b) => a.start_date.localeCompare(b.start_date))

export interface CalendarDay { day: number; kind: 'school' | 'sunday' | 'holiday' }
export interface CalendarMonth { name: string; weeks: (CalendarDay | null)[][] }

/** Every month of the year in weeks that begin on Sunday, as on a wall calendar. */
export function calendarMonths(year: CalendarYear, holidays: Holiday[]): CalendarMonth[] {
  return yearMonths(year.start_date, year.end_date).map((month) => {
    const first = new Date(`${month}-01T00:00:00Z`), days: (CalendarDay | null)[] = Array(first.getUTCDay()).fill(null)
    for (let date = `${month}-01`; date.startsWith(month); date = addDays(date, 1)) {
      const off = holidays.some(({ starts, ends }) => starts <= date && date <= ends)
      days.push({ day: Number(date.slice(8)), kind: off ? 'holiday' : days.length % 7 === 0 ? 'sunday' : 'school' })
    }
    while (days.length % 7) days.push(null)
    return { name: monthName(month), weeks: Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7)) }
  })
}

const part = (options: Intl.DateTimeFormatOptions) => { const format = new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }); return (day: string) => format.format(new Date(`${day}T00:00:00Z`)) }
const WEEKDAY = part({ weekday: 'short' }), DAY = part({ day: 'numeric' }), DATE = part({ day: 'numeric', month: 'short' })

/** Short enough for a narrow column. The year stands above the list. */
export const shortDays = ({ starts, ends }: Pick<Holiday, 'starts' | 'ends'>) =>
  starts === ends ? `${DATE(starts)}, ${WEEKDAY(starts)}` : `${starts.slice(0, 7) === ends.slice(0, 7) ? DAY(starts) : DATE(starts)} to ${DATE(ends)}`

/** Cuts a list into two columns of about the same height. `lines` says how many lines a row takes. */
export function twoColumns<T>(rows: T[], lines: (row: T) => number): { columns: [T[], T[]]; height: number } {
  const all = rows.reduce((total, row) => total + lines(row), 0)
  let left = 0, cut = 0
  while (cut < rows.length && left < all / 2) left += lines(rows[cut++])
  return { columns: [rows.slice(0, cut), rows.slice(cut)], height: Math.max(left, all - left) }
}
