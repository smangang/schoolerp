import type { AppRole } from './session'
import type { MenuItem } from './staff-menu'

/** One line of the results. */
export interface Hit {
  title: string
  detail?: string
  /** Stands at the end of the line, such as an amount. */
  side?: string
  href: string
  more?: { href: string; label: string }[]
}
export interface HitGroup {
  name: string
  hits: Hit[]
  /** There are more than these. */
  cut?: boolean
}

export const SHORTEST = 2
/** Lines in each group. */
export const MOST = 5

export const group = (name: string, hits: Hit[]): HitGroup => ({ name, hits: hits.slice(0, MOST), cut: hits.length > MOST })

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)

/** True when every word of the search begins a word of the text: "fee am" finds "Fee amounts". */
export function beginsWords(search: string, text: string): boolean {
  const asked = words(search), there = words(text)
  return asked.length > 0 && asked.every((word) => there.some((other) => other.startsWith(word)))
}

/** The number of a receipt or an expense, typed as on the paper (R00012), shorter (r12) or as a bare number. */
export function paperNumber(search: string, letter: string): number | null {
  const found = new RegExp(`^(?:${letter}[\\s-]*)?0*([1-9]\\d{0,6})$`, 'i').exec(search.trim())
  return found ? Number(found[1]) : null
}

/** The digits of a search that can be a phone number, without the code of the country, or null. */
export function phoneDigits(search: string): string | null {
  if (!/^[\d\s+()-]+$/.test(search)) return null
  const digits = search.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return digits.length >= 5 ? digits : null
}

/** Phone numbers are kept as they were typed, so spaces between the digits do not matter. */
export const hasDigits = (phone: string | null | undefined, digits: string) => (phone ?? '').replace(/\D/g, '').includes(digits)

export interface SearchPage { href: string; label: string; group?: string }

/** Pages without a place in the menu. */
const MORE: (SearchPage & { admin?: boolean })[] = [
  { href: '/admin/students/new', label: 'Add a student', group: 'Students' },
  { href: '/fees/expenses/new', label: 'Add an expense', group: 'Fees' },
  { href: '/staff/new', label: 'Add a staff record', group: 'Staff', admin: true },
  { href: '/admin/staff/new', label: 'Create a staff account', group: 'Staff', admin: true },
  { href: '/exams/new', label: 'Add an exam', group: 'Teaching', admin: true },
  { href: '/admin/students/certificates/signatures', label: 'Signatures on certificates', group: 'Students' },
  { href: '/portal/password', label: 'Change your password' },
]

export const searchPages = (menu: MenuItem[], role: AppRole): SearchPage[] => [
  ...menu.flatMap((item): SearchPage[] => ('links' in item ? item.links.map((link) => ({ ...link, group: item.label })) : [item])),
  ...MORE.filter(({ admin }) => !admin || role === 'super_admin').map(({ href, label, group }) => ({ href, label, group })),
]

/** Other words people use for a page. */
const ALSO: Record<string, string> = {
  '/today': 'home summary charts',
  '/reports': 'pdf excel board download',
  '/attendance': 'absent present register',
  '/timetable': 'periods',
  '/admin/settings/timings': 'summer winter hours periods break bell',
  '/exams': 'marks results report cards',
  '/payroll': 'salary salaries payslips wages',
  '/staff': 'teachers employees',
  '/admin/staff': 'teachers users logins',
  '/admin/students/accounts': 'logins parents',
  '/admin/students/certificates': 'tc transfer character provisional bonafide',
  '/admin/students/merit': 'ranks toppers',
  '/admin/admissions': 'applications enquiries inquiries',
  '/fees': 'dues balance owing',
  '/fees/collection': 'receipts payments day book',
  '/fees/bills': 'invoices',
  '/fees/online': 'razorpay upi refunds',
  '/fees/structure': 'fee structure tuition',
  '/fees/expenses': 'spending costs vouchers',
  '/admin/classes': 'sections subjects promote school year',
  '/holidays': 'calendar',
  '/messages': 'contacts notices',
  '/admin/website/details': 'logo address phone principal',
  '/admin/website': 'news gallery pages',
  '/admin/settings/colours': 'colors theme',
  '/admin/settings/backups': 'restore cloud',
  '/admin/settings/internet': 'online tunnel cloudflare',
}

/** The pages with the words in their own name first. */
export function findPages(pages: SearchPage[], search: string): Hit[] {
  const named = pages.filter(({ label }) => beginsWords(search, label))
  const others = pages.filter((page) => !named.includes(page) && beginsWords(search, `${page.label} ${page.group ?? ''} ${ALSO[page.href] ?? ''}`))
  return [...named, ...others].map(({ href, label, group }) => ({ href, title: label, side: group }))
}
