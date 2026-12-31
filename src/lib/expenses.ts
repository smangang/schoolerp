import { isDate, today } from './dates.ts'
import { money, parseMoney } from './fees.ts'

/** Offered before the school has used any of its own. */
export const CATEGORIES = [
  'Salaries', 'Electricity', 'Water', 'Phone and internet', 'Rent', 'Repairs', 'Cleaning', 'Stationery', 'Books and teaching material',
  'Furniture and equipment', 'Transport and fuel', 'Events', 'Bank and payment charges', 'Taxes and government fees',
]
/** The value of the choice that lets the office type a new kind. */
export const NEW_CATEGORY = '+'

export const PAID_BY = ['Cash', 'UPI', 'BankTransfer', 'Cheque'] as const
export type PaidBy = (typeof PAID_BY)[number]
export const PAID_BY_LABEL: Record<PaidBy, string> = { Cash: 'Cash', UPI: 'UPI', BankTransfer: 'Bank transfer', Cheque: 'Cheque' }

export const expenseNo = (no: number) => `E${String(no).padStart(5, '0')}`

/** The usual kinds and the school's own, without doubles that differ only in capitals. */
export function categoryChoices(used: string[]): string[] {
  const all = new Map([...CATEGORIES, ...used].map((name) => [name.toLowerCase(), name]))
  return [...all.values()].sort((a, b) => a.localeCompare(b))
}

export interface ExpenseText { spent_on: string; category: string; paid_to: string; amount: number; paid_by: PaidBy; reference: string | null; note: string | null }

export function checkExpense(form: FormData, now = today()): { value: ExpenseText } | { error: string } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  }
  const line = (key: string) => text(key).replace(/\s+/g, ' ')
  const spent_on = text('spent_on'), chosen = line('category'), paid_to = line('paid_to'), paid_by = text('paid_by'), reference = line('reference'), note = text('note')
  const category = chosen === NEW_CATEGORY ? line('new_category') : chosen
  const amount = parseMoney(text('amount'))
  if (!isDate(spent_on) || spent_on < '2000-01-01') return { error: 'Check the date.' }
  if (spent_on > now) return { error: 'The date is in the future. Enter the expense when it is paid.' }
  if (!category || category.length > 40) return { error: 'Choose what it was for, or write a new kind of up to 40 letters.' }
  if (!paid_to || paid_to.length > 120) return { error: 'Write who was paid, up to 120 letters.' }
  if (!amount) return { error: 'Enter the amount in rupees, such as 1200 or 1200.50.' }
  if (!PAID_BY.includes(paid_by as PaidBy)) return { error: 'Choose how it was paid.' }
  if (reference.length > 60) return { error: 'Shorten the reference to 60 letters.' }
  if (note.length > 500) return { error: 'Shorten the note to 500 letters.' }
  return { value: { spent_on, category, paid_to, amount, paid_by: paid_by as PaidBy, reference: reference || null, note: note || null } }
}

/** The first day of the month that lies `count - 1` months before today's month. */
export const monthsBack = (count: number, now = today()) =>
  new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - count, 1)).toISOString().slice(0, 10)

/** The last day of a month given as YYYY-MM. */
export const monthEnd = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10)

/** Money that can be below zero, with the minus sign before the rupee sign. */
export const balance = (amount: number) => (amount < 0 ? `−${money(-amount)}` : money(amount))
