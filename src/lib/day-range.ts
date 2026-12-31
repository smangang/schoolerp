import { isDate, today } from './dates.ts'

const MAX_DAYS = 366

/** The days from `from` to `to` in an address, with what is wrong with them. `first` is used when no first day is given. */
export function readDays(get: (key: string) => unknown, first: string, now = today()): { from: string; to: string; problem: string | null } {
  const day = (key: string, otherwise: string) => { const value = get(key); return typeof value === 'string' && isDate(value) ? value : otherwise }
  const from = day('from', first)
  const to = day('to', from > now ? from : now)
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
  return { from, to, problem: days < 1 ? 'The first day is after the last one.' : days > MAX_DAYS ? 'Choose at most one year.' : null }
}
