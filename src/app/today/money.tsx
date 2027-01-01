import type { TileData } from '@/components/charts'
import { balance } from '@/lib/expenses'
import { money, sum } from '@/lib/fees'
import type { DuesData, MoneyData } from '@/lib/reports'
import { count } from '@/lib/today'

export const MONTHS = 6
export const MONTHS_NOTE = `In the last ${MONTHS} months`
const both = ({ months }: MoneyData) => months.at(-1) ?? { fees: 0, spent: 0 }

/** `recent` ends with the running month. */
export function moneyTiles({ now, recent, day, dues }: { now: string; recent: MoneyData; day: MoneyData; dues: DuesData }): TileData[] {
  const month = both(recent), today = both(day), left = sum([month.fees, -month.spent])
  const overdue = sum(dues.classes.map((row) => row.overdue)), owed = sum(dues.classes.map((row) => row.balance)), students = dues.classes.reduce((all, row) => all + row.students, 0)
  const days = `from=${now.slice(0, 7)}-01&to=${now}`
  return [
    { label: 'Fees this month', value: money(month.fees), note: `${money(today.fees)} today`, href: `/fees/collection?${days}` },
    { label: 'Spent this month', value: money(month.spent), note: `${money(today.spent)} today, ${balance(left)} left over this month`, href: `/fees/expenses?${days}` },
    { label: 'Overdue fees', value: money(overdue), note: students ? `${money(owed)} owed in all by ${count(students, 'student')}` : 'Nobody owes any fees', href: '/fees?show=overdue', ...(overdue ? { tone: 'closed' as const } : {}) },
  ]
}
