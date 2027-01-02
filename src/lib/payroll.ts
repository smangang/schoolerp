import { isDate, today } from './dates.ts'
import type { Chart } from './charts.ts'
import { PAID_BY, type PaidBy } from './expenses.ts'
import { shortMonth } from './reports.ts'
import type { Sheet } from './xlsx.ts'

export const KINDS = ['Teaching', 'NonTeaching'] as const
export type StaffKind = (typeof KINDS)[number]
export const STAFF_KIND_LABEL: Record<StaffKind, string> = { Teaching: 'Teaching', NonTeaching: 'Non-teaching' }
export const CONTRACTS = ['Permanent', 'Temporary', 'PartTime'] as const
export type Contract = (typeof CONTRACTS)[number]
export const CONTRACT_LABEL: Record<Contract, string> = { Permanent: 'Permanent', Temporary: 'Temporary', PartTime: 'Part time' }

export const GENDERS = ['Female', 'Male', 'Other'] as const
export const MARITAL = ['Single', 'Married', 'Other'] as const
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export const TEACHER_LEVELS = ['PrePrimary', 'PRT', 'TGT', 'PGT'] as const
export const TEACHER_LEVEL_LABEL: Record<(typeof TEACHER_LEVELS)[number], string> = { PrePrimary: 'Pre-primary teacher', PRT: 'Primary teacher (PRT)', TGT: 'Trained graduate teacher (TGT)', PGT: 'Postgraduate teacher (PGT)' }
export const DEPARTMENTS = ['Teaching', 'Office', 'Library', 'Laboratory', 'Sports', 'Transport', 'Security', 'Cleaning', 'Kitchen', 'Hostel']

export const JOB_TITLES = ['Principal', 'Vice principal', 'Teacher', 'Librarian', 'Lab assistant', 'Office assistant', 'Accountant', 'HR officer', 'Bus driver', 'Bus attendant', 'Cleaner', 'Guard', 'Gardener', 'Cook']
export const ALLOWANCES = ['House rent', 'Travel', 'Medical', 'Special allowance', 'Class teacher allowance']
export const DEDUCTIONS = ['Income tax (TDS)', 'Loan', 'Insurance', 'School bus', 'Staff quarters', 'Fine']
export const EXTRAS = ['Bonus', 'Extra classes', 'Overtime', 'Arrears', 'Exam duty']

export interface PayLine { name: string; amount: number }
export const MOST_LINES = 12


export const staffNo = (no: number) => `ST${String(no).padStart(3, '0')}`

export interface Employee {
  id: string; employee_no: number; profile_id: string | null; full_name: string; kind: StaffKind; job_title: string; contract: Contract
  joined_on: string; left_on: string | null; phone: string | null; address: string | null; birth_date: string | null; qualification: string | null; emergency_contact: string | null
  bank_name: string | null; bank_account: string | null; bank_ifsc: string | null; pan: string | null; uan: string | null; pf: boolean; pt: boolean; whatsapp_off: boolean; note: string | null
  email: string | null; gender: (typeof GENDERS)[number] | null; marital_status: (typeof MARITAL)[number] | null; relative_name: string | null; blood_group: (typeof BLOOD_GROUPS)[number] | null; home_address: string | null
  department: string | null; work_hours: string | null; teacher_level: (typeof TEACHER_LEVELS)[number] | null; teaches: string | null
}
export type EmployeeInput = Omit<Employee, 'id' | 'employee_no'>

const reader = (form: FormData) => (key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
}
const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/

export function checkEmployee(form: FormData, now = today()): { value: EmployeeInput } | { error: string } {
  const text = reader(form), solid = (key: string) => text(key).replace(/\s/g, '').toUpperCase()
  const full_name = text('full_name'), job_title = text('job_title').replace(/\s+/g, ' ')
  const kind = KINDS.find((one) => one === text('kind')), contract = CONTRACTS.find((one) => one === text('contract'))
  const joined_on = text('joined_on'), left_on = text('left_on'), birth_date = text('birth_date'), phone = text('phone'), profile_id = text('profile_id')
  const email = text('email').toLowerCase(), pick = <T extends string>(key: string, list: readonly T[]) => list.find((one) => one === text(key)) ?? null
  const bank_account = solid('bank_account'), bank_ifsc = solid('bank_ifsc'), pan = solid('pan'), uan = solid('uan'), pf = form.get('pf') === 'on'
  if (!full_name || full_name.length > 200) return { error: 'Enter the person’s full name.' }
  if (!kind) return { error: 'Choose teaching or non-teaching.' }
  if (!job_title || job_title.length > 80) return { error: 'Write the job, up to 80 letters.' }
  if (!contract) return { error: 'Choose how the person is employed.' }
  if (!isDate(joined_on) || joined_on < '1950-01-01') return { error: 'Check the day of joining.' }
  // 2222 for 2022 would leave them out of every payroll.
  if (Number(joined_on.slice(0, 4)) > Number(today().slice(0, 4)) + 1) return { error: `Check the year of joining. ${joined_on.slice(0, 4)} is too far ahead.` }
  if (left_on && (!isDate(left_on) || left_on < joined_on)) return { error: 'The last day is before the day of joining.' }
  if (birth_date && (!isDate(birth_date) || birth_date >= now || birth_date < '1920-01-01')) return { error: 'Check the date of birth.' }
  if (phone && !/^[0-9+() -]{6,20}$/.test(phone)) return { error: 'Check the phone number, or leave it empty.' }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { error: 'Check the email address, or leave it empty.' }
  if (bank_account && !/^\d{6,20}$/.test(bank_account)) return { error: 'The account number has 6 to 20 digits.' }
  if (bank_ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bank_ifsc)) return { error: 'The IFSC has 11 letters and digits, such as SBIN0001234.' }
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return { error: 'The PAN has 10 letters and digits, such as ABCDE1234F.' }
  if (uan && !/^\d{12}$/.test(uan)) return { error: 'The UAN has 12 digits.' }
  const long = ([['address', 500, 'address'], ['qualification', 200, 'qualification'], ['emergency_contact', 200, 'emergency contact'], ['bank_name', 80, 'name of the bank'], ['note', 1000, 'note'],
    ['relative_name', 200, 'name of the father, mother or spouse'], ['home_address', 500, 'permanent address'], ['department', 80, 'department'], ['work_hours', 80, 'hours of work'], ['teaches', 200, 'subjects']] as const).find(([key, most]) => text(key).length > most)
  if (long) return { error: `Shorten the ${long[2]} to ${long[1]} letters.` }
  if (profile_id && !UUID.test(profile_id)) return { error: 'Choose the sign-in account again.' }
  return { value: {
    full_name, kind, job_title, contract, joined_on, left_on: left_on || null, birth_date: birth_date || null, phone: phone || null, profile_id: profile_id || null,
    address: text('address') || null, qualification: text('qualification') || null, emergency_contact: text('emergency_contact') || null, bank_name: text('bank_name') || null,
    bank_account: bank_account || null, bank_ifsc: bank_ifsc || null, pan: pan || null, uan: uan || null, pf, pt: form.get('pt') === 'on', whatsapp_off: form.get('whatsapp') !== 'on', note: text('note') || null,
    email: email || null, gender: pick('gender', GENDERS), marital_status: pick('marital_status', MARITAL), relative_name: text('relative_name') || null, blood_group: pick('blood_group', BLOOD_GROUPS), home_address: text('home_address') || null,
    department: text('department') || null, work_hours: text('work_hours') || null,
    teacher_level: kind === 'Teaching' ? pick('teacher_level', TEACHER_LEVELS) : null, teaches: kind === 'Teaching' ? text('teaches') || null : null,
  } }
}

/** Whole rupees as typed, such as "12,000", or null. */
export function wholeRupees(text: string): number | null {
  const plain = text.replace(/[₹,\s]/g, '').replace(/\.0{1,2}$/, '')
  return /^\d{1,7}$/.test(plain) ? Number(plain) : null
}

/** Rows of a name and an amount. Rows left empty do not count. */
export function readLines(form: FormData, key: string): { lines: PayLine[] } | { error: string } {
  const names = form.getAll(`${key}_name`).map((value) => String(value).trim().replace(/\s+/g, ' ')), amounts = form.getAll(`${key}_amount`).map(String)
  const lines: PayLine[] = []
  for (const [i, name] of names.entries()) {
    const typed = (amounts[i] ?? '').trim()
    if (!name && !typed) continue
    const amount = wholeRupees(typed)
    if (!name || name.length > 40) return { error: 'Give every amount a name of up to 40 letters.' }
    if (!amount) return { error: `Enter the amount for ${name} in whole rupees.` }
    lines.push({ name, amount })
  }
  return lines.length > MOST_LINES ? { error: `Use at most ${MOST_LINES} lines.` } : { lines }
}

export const isMonth = (text: unknown): text is string => typeof text === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(text)

export interface SalaryInput { starts: string; basic: number; da: number; allowances: PayLine[]; deductions: PayLine[] }
export const salaryTotal = ({ basic, da, allowances }: Pick<SalaryInput, 'basic' | 'da' | 'allowances'>) => basic + da + allowances.reduce((all, { amount }) => all + amount, 0)

export function checkSalary(form: FormData): { value: SalaryInput } | { error: string } {
  const text = reader(form), month = text('month'), basic = wholeRupees(text('basic')), da = text('da') ? wholeRupees(text('da')) : 0
  if (!isMonth(month)) return { error: 'Choose the month from which the salary counts.' }
  if (!basic) return { error: 'Enter the basic salary in whole rupees, such as 15000.' }
  if (da === null) return { error: 'Enter the dearness allowance in whole rupees, or leave it empty.' }
  const allowances = readLines(form, 'allowance'), deductions = readLines(form, 'deduction')
  if ('error' in allowances) return allowances
  if ('error' in deductions) return deductions
  return { value: { starts: `${month}-01`, basic, da, allowances: allowances.lines, deductions: deductions.lines } }
}

export function checkAdvance(form: FormData, now = today()): { value: { given_on: string; amount: number; monthly: number; note: string } } | { error: string } {
  const text = reader(form), given_on = text('given_on'), amount = wholeRupees(text('amount')), monthly = wholeRupees(text('monthly')), note = text('note')
  if (!isDate(given_on) || given_on > now || given_on < '2000-01-01') return { error: 'Check the day it was given.' }
  if (!amount) return { error: 'Enter the amount in whole rupees.' }
  if (monthly === null || monthly > amount) return { error: 'Enter how much is held back each month, up to the whole amount.' }
  if (note.length > 200) return { error: 'Shorten the note to 200 letters.' }
  return { value: { given_on, amount, monthly, note } }
}

export interface Slab { from: number; tax: number; extra?: number }
export interface PayrollSettings { pf_rate: number; pf_employer_rate: number; pf_limit: number | null; pt_slabs: Slab[]; pt_extra_month: number | null }

export function checkSettings(form: FormData): { value: PayrollSettings } | { error: string } {
  const text = reader(form)
  const rate = (key: string) => { const typed = text(key).replace('%', '').trim(); return /^\d{1,2}(\.\d{1,2})?$/.test(typed) && Number(typed) <= 30 ? Number(typed) : null }
  const pf_rate = rate('pf_rate'), pf_employer_rate = rate('pf_employer_rate'), limit = text('pf_limit') ? wholeRupees(text('pf_limit')) : undefined, extraMonth = text('pt_extra_month')
  if (pf_rate === null || pf_employer_rate === null) return { error: 'Enter each PF share as a percentage from 0 to 30.' }
  if (limit === null || limit === 0) return { error: 'Enter the PF wage limit in whole rupees, or leave it empty.' }
  if (extraMonth && !/^([1-9]|1[0-2])$/.test(extraMonth)) return { error: 'Choose the month again.' }
  const from = form.getAll('slab_from').map(String), tax = form.getAll('slab_tax').map(String), extra = form.getAll('slab_extra').map(String)
  const pt_slabs: Slab[] = []
  for (const [i, typed] of from.entries()) {
    if (!typed.trim() && !(tax[i] ?? '').trim()) continue
    const start = wholeRupees(typed), amount = wholeRupees(tax[i] ?? ''), other = (extra[i] ?? '').trim() ? wholeRupees(extra[i]) : undefined
    if (start === null || amount === null || amount > 99_999 || other === null || (other ?? 0) > 99_999) return { error: 'Give every slab the salary from which it counts and its tax, in whole rupees.' }
    if (pt_slabs.some((slab) => slab.from === start)) return { error: 'Two slabs begin at the same salary.' }
    pt_slabs.push({ from: start, tax: amount, ...(other === undefined || !extraMonth ? {} : { extra: other }) })
  }
  if (pt_slabs.length > MOST_LINES) return { error: `Use at most ${MOST_LINES} slabs.` }
  return { value: { pf_rate, pf_employer_rate, pf_limit: limit ?? null, pt_slabs: pt_slabs.sort((a, b) => a.from - b.from), pt_extra_month: extraMonth ? Number(extraMonth) : null } }
}

/** What HR enters for one person in one month. */
export function checkSlip(form: FormData): { value: { unpaid: number | null; more: PayLine[]; less: PayLine[]; note: string } } | { error: string } {
  const text = reader(form), typed = text('unpaid'), unpaid = typed === '' ? null : Number(typed), note = text('note')
  if (unpaid !== null && !(unpaid >= 0 && unpaid <= 31 && Number.isInteger(unpaid * 2))) return { error: 'Enter unpaid days from 0 to 31, in whole or half days.' }
  const more = readLines(form, 'more'), less = readLines(form, 'less')
  if ('error' in more) return more
  if ('error' in less) return less
  if (note.length > 200) return { error: 'Shorten the note to 200 letters.' }
  return { value: { unpaid, more: more.lines, less: less.lines, note } }
}

export function checkPayment(form: FormData, month: string, now = today()): { value: { day: string; way: PaidBy; ref: string; slips: string[] } } | { error: string } {
  const text = reader(form), day = text('paid_on'), way = PAID_BY.find((one) => one === text('method')), ref = text('reference').replace(/\s+/g, ' '), slips = form.getAll('slip').map(String)
  if (!slips.length) return { error: 'Tick the people who were paid.' }
  if (!slips.every((slip) => UUID.test(slip)) || new Set(slips).size !== slips.length) return { error: 'Tick the people again.' }
  if (!isDate(day) || day > now || day < `${month}-01`) return { error: 'Check the day of payment.' }
  if (!way) return { error: 'Choose how they were paid.' }
  if (ref.length > 60) return { error: 'Shorten the reference to 60 letters.' }
  return { value: { day, way, ref, slips } }
}

export type PayrollStatus = 'Draft' | 'Submitted' | 'Approved'
export interface PayrollMonth {
  month: string; status: PayrollStatus; reply: string | null; people: number; gross: number; net: number; pf: number; pf_employer: number; pt: number; teaching: number; unpaid: number
}
/** Where a month stands, in words. */
export const standing = ({ status, unpaid, people }: Pick<PayrollMonth, 'status' | 'unpaid' | 'people'>) =>
  status === 'Draft' ? 'In preparation' : status === 'Submitted' ? 'Waiting for approval' : unpaid === people && people ? 'Approved, not paid yet' : unpaid ? `Approved, ${unpaid} not paid yet` : 'Paid'

const shift = (month: string, by: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 7)

/** The months that can be begun now, the likeliest first. None while one is unfinished. */
export function nextMonths(runs: Pick<PayrollMonth, 'month' | 'status'>[], now = today()): string[] {
  const running = now.slice(0, 7)
  if (runs.some(({ status }) => status !== 'Approved')) return []
  // The first payroll can look back three months, so that the school can begin with a month it knows.
  const last = runs.map(({ month }) => month.slice(0, 7)).sort().at(-1) ?? shift(running, -4)
  const months: string[] = []
  for (let month = shift(last, 1); month <= running && months.length < 24; month = shift(month, 1)) months.push(month)
  // Until the last week of a month, its salaries are seldom due.
  return runs.length || Number(now.slice(8)) >= 24 ? (runs.length ? months : months.reverse()) : [...months.slice(0, -1).reverse(), running]
}

export interface Person { no: number; name: string; kind: StaffKind; job: string; joined_on: string; bank: string | null; account: string | null; ifsc: string | null; pan: string | null; uan: string | null }
export interface Payslip {
  id: string; month: string; employee_id: string; person: Person; unpaid_days: number | null; extras: PayLine[]; cuts: PayLine[]; note: string | null; leave_days: number; days: number
  earnings: (PayLine & { full?: number })[]; deductions: PayLine[]; gross: number; pf: number; pf_employer: number; pt: number; net: number; payment_id: string | null
}

/** What the person who approves should look at, compared with the last payslip of the same person. */
export function remarks(slip: Payslip, before: Payslip | undefined): string[] {
  const list: string[] = []
  if (slip.net < 0) list.push('More is held back than earned')
  if (slip.days < 30) list.push(`Paid for ${slip.days} of 30 days`)
  if (!before) list.push('First payslip')
  else if (slip.person.account !== before.person.account || slip.person.ifsc !== before.person.ifsc) list.push('Bank account changed')
  const full = (one: Payslip) => one.earnings.reduce((all, line) => all + (line.full ?? 0), 0)
  if (before && full(slip) !== full(before)) list.push(full(slip) > full(before) ? 'Salary raised' : 'Salary lowered')
  for (const { name } of slip.extras) list.push(name)
  return list
}

/** Each name once, with its total, in the order of first use. For the columns of the register. */
export function lineNames(lines: PayLine[][]): string[] {
  return [...new Set(lines.flat().map(({ name }) => name))]
}
export const lineSum = (lines: PayLine[], name: string) => lines.filter((line) => line.name === name).reduce((all, { amount }) => all + amount, 0)

/** Everyone of one month with each kind of pay and deduction in a column of its own. `wide` adds what only a spreadsheet has room for. */
export function register(slips: Payslip[], wide: boolean): Sheet {
  const pays = lineNames(slips.map(({ earnings }) => earnings)), held = lineNames(slips.map(({ deductions }) => deductions))
  // On paper, the less usual kinds share one column each.
  const most = wide ? Infinity : 3, rest = (names: string[], lines: PayLine[]) => names.slice(most).reduce((all, name) => all + lineSum(lines, name), 0) || null
  const columns = (names: string[], other: string) => [...names.slice(0, most).map((name) => ({ name: `${name} (₹)`, kind: 'money' as const, total: true })), ...(names.length > most ? [{ name: `${other} (₹)`, kind: 'money' as const, total: true }] : [])]
  const cells = (names: string[], lines: PayLine[]) => [...names.slice(0, most).map((name) => lineSum(lines, name) || null), ...(names.length > most ? [rest(names, lines)] : [])]
  // A name can stand for pay as well as for a deduction, and a sheet needs different headings.
  const apart = held.map((name) => (pays.includes(name) ? `${name}, held back` : name)), renamed = (lines: PayLine[]) => lines.map(({ name, amount }) => ({ name: pays.includes(name) ? `${name}, held back` : name, amount }))
  return {
    name: 'Salaries',
    columns: [
      { name: 'No.', width: 9 }, { name: 'Name', width: 26 }, ...(wide ? [{ name: 'Kind', width: 14 }] : []), { name: 'Job', width: 18 }, { name: 'Days', kind: 'number', width: 7 },
      ...columns(pays, 'Other pay'), { name: 'Earned (₹)', kind: 'money', total: true }, ...columns(apart, 'Other deductions'), { name: 'Held back (₹)', kind: 'money', total: true }, { name: 'To be paid (₹)', kind: 'money', total: true },
      ...(wide ? [{ name: 'School’s PF share (₹)', kind: 'money' as const, total: true }, { name: 'UAN', width: 15 }, { name: 'PAN', width: 13 }, { name: 'Paid', width: 8 }, { name: 'Note', width: 30 }] : []),
    ],
    rows: slips.map((slip) => [
      staffNo(slip.person.no), slip.person.name, ...(wide ? [STAFF_KIND_LABEL[slip.person.kind]] : []), slip.person.job, slip.days,
      ...cells(pays, slip.earnings), slip.gross, ...cells(apart, renamed(slip.deductions)), slip.gross - slip.net, slip.net,
      ...(wide ? [slip.pf_employer || null, slip.person.uan, slip.person.pan, slip.payment_id ? 'Yes' : 'No', slip.note] : []),
    ]),
  }
}

const inMonths = (months: PayrollMonth[]) => [...months].filter(({ status }) => status === 'Approved').sort((a, b) => a.month.localeCompare(b.month)).slice(-12)
export const costChart = (months: PayrollMonth[]): Chart => ({
  kind: 'columns', title: 'Salaries by month', note: 'Earned, in approved months', unit: 'money', labels: inMonths(months).map(({ month }) => shortMonth(month)),
  series: [{ name: 'Teaching', tone: 1, values: inMonths(months).map(({ teaching }) => teaching) }, { name: 'Non-teaching', tone: 2, values: inMonths(months).map(({ gross, teaching }) => gross - teaching) }],
})
