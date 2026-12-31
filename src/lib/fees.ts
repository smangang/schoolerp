export const FREQUENCIES = ['Monthly', 'Quarterly', 'Annual'] as const
export type Frequency = (typeof FREQUENCIES)[number]
export const FREQUENCY_LABEL: Record<Frequency, string> = { Monthly: 'Every month', Quarterly: 'Every 3 months', Annual: 'Once a year' }

export const COUNTER_MODES = ['Cash', 'UPI_Counter', 'BankTransfer'] as const
export type PaymentMode = (typeof COUNTER_MODES)[number] | 'Razorpay'
export const MODE_LABEL: Record<PaymentMode, string> = { Cash: 'Cash', UPI_Counter: 'UPI', BankTransfer: 'Bank transfer', Razorpay: 'Online' }

export interface Bill {
  id: string
  title: string
  frequency: Frequency | null
  month_year: string | null
  amount_due: number
  discount: number
  amount_paid: number
  balance: number
  due_date: string
  note: string | null
}

const rupees = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** ₹1,20,500 or ₹1,200.50. */
export const money = (amount: number) => `₹${rupees.format(amount).replace(/\.00$/, '')}`

/** Rupees as typed, such as "1,200.50", or null when that is not an amount. */
export function parseMoney(text: string): number | null {
  const plain = text.replace(/[₹,\s]/g, '')
  return /^\d{1,9}(\.\d{1,2})?$/.test(plain) ? Number(plain) : null
}

// Adding rupees as fractions drifts, so sums are made in paise.
const paise = (amount: number) => Math.round(amount * 100)
export const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + paise(amount), 0) / 100

/** Spreads a payment over the bills in the order given. Null when it is more than they come to. */
export function spread(amount: number, bills: { id: string; balance: number }[]): { bill: string; amount: number }[] | null {
  let left = paise(amount)
  const parts = bills.flatMap(({ id, balance }) => {
    const part = Math.min(left, paise(balance))
    left -= part
    return part > 0 ? [{ bill: id, amount: part / 100 }] : []
  })
  return left > 0 ? null : parts
}

const monthNames = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' })
const MONTH = monthNames({ month: 'long', year: 'numeric' })
const MONTH_ONLY = monthNames({ month: 'long' })
const monthDate = (month: string, shift = 0) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + shift, 1))

/** "January 2027" from 2027-01. */
export const monthName = (month: string) => MONTH.format(monthDate(month))

/** What a bill is for, such as "Tuition, January 2027" or "Exam, January to March 2027". */
export function billName({ title, frequency, month_year }: Pick<Bill, 'title' | 'frequency' | 'month_year'>): string {
  if (!month_year || !frequency) return title
  if (frequency === 'Monthly') return `${title}, ${monthName(month_year)}`
  if (frequency === 'Quarterly') return `${title}, ${MONTH_ONLY.format(monthDate(month_year))} to ${MONTH.format(monthDate(month_year, 2))}`
  return `${title}, year from ${monthName(month_year)}`
}

/** Every month of a school year as YYYY-MM. */
export function yearMonths(start: string, end: string): string[] {
  const months: string[] = []
  for (let i = 0; i < 36; i++) {
    const month = monthDate(start, i).toISOString().slice(0, 7)
    if (month > end.slice(0, 7)) break
    months.push(month)
  }
  return months
}

export const receiptNo = (no: number) => `R${String(no).padStart(5, '0')}`

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const SCALE: [number, string][] = [[10_000_000, 'crore'], [100_000, 'lakh'], [1000, 'thousand'], [100, 'hundred']]

/** 1250 as "one thousand two hundred fifty". Empty for 0. */
export function numberInWords(n: number): string {
  for (const [size, name] of SCALE) {
    if (n >= size) return [numberInWords(Math.floor(n / size)), name, numberInWords(n % size)].filter(Boolean).join(' ')
  }
  return n < 20 ? ONES[n] : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join('-')
}

/** "Rupees one lakh twenty thousand and fifty paise only", as receipts are written in India. */
export function amountInWords(amount: number): string {
  const whole = Math.floor(paise(amount) / 100)
  const rest = paise(amount) % 100
  return `Rupees ${numberInWords(whole) || 'zero'}${rest ? ` and ${numberInWords(rest)} paise` : ''} only`
}
