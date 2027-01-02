import 'server-only'
import { ROLES, type StaffAccount } from '@/app/admin/staff/roles'
import { STATUS_LABEL, type AdmissionStatus } from '@/lib/admission-form'
import { CERTIFICATE_LABEL, type CertificateType } from '@/lib/certificates'
import { formatDate, today } from '@/lib/dates'
import { expenseNo } from '@/lib/expenses'
import { money, receiptNo } from '@/lib/fees'
import { comingHolidays, holidayDays, type Holiday } from '@/lib/holidays'
import { address, matches } from '@/lib/paging'
import { staffNo } from '@/lib/payroll'
import { beginsWords, group, hasDigits, MOST, paperNumber, phoneDigits, type Hit, type HitGroup } from '@/lib/quick-search'
import { plainWords, searchFilter } from '@/lib/search'
import { STUDENT_STATUS_LABEL, type StudentStatus } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

async function read<T>(query: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query
  if (error) throw new Error(`The quick search failed: ${error.message}`)
  return data ?? []
}
const list = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(', ')

/** Narrows a list to the rows with every word in one of the columns, in any order. */
function withWords<Q extends { or(filter: string): Q }>(query: Q, columns: string[], text: string): Q {
  for (const word of text.split(/\s+/)) {
    const filter = searchFilter(columns, word)
    if (filter) query = query.or(filter)
  }
  return query
}

/** The same with a phone number among the columns. The digits are looked for with anything between them, and then compared without it. */
interface Rows { or(filter: string): Rows; limit(count: number): PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> }
async function people<T extends object>(query: Rows, columns: string[], phone: keyof T & string, text: string): Promise<T[]> {
  const digits = phoneDigits(text)
  // A few digits are in far too many phone numbers.
  if (!digits) return read(withWords(query, /^\d+$/.test(text) ? columns : [...columns, phone], text).limit(MOST + 1)) as Promise<T[]>
  const rows = await read(query.or(`${phone}.ilike.%${[...digits].join('%')}%,${searchFilter(columns, text) ?? ''}`.replace(/,$/, '')).limit(200)) as T[]
  return rows.filter((row) => hasDigits(row[phone] as string | null, digits) || columns.some((column) => matches(text, row[column as keyof T] as string | null)))
}

interface StudentRow { id: string; full_name: string; admission_no: string; guardian_name: string | null; guardian_phone: string | null; status: StudentStatus; class_name: string; balance: number }
/** With whether the first one has exactly the admission number that was typed. */
async function students(supabase: Client, text: string): Promise<{ hits: Hit[]; exact: boolean }> {
  const accounts = () => supabase.from('fee_accounts').select('id, full_name, admission_no, guardian_name, guardian_phone, status, class_name, balance').order('status').order('full_name').order('id')
  const term = plainWords(text)
  const all = await people<StudentRow>(accounts(), ['full_name', 'admission_no', 'guardian_name', 'class_name'], 'guardian_phone', text)
  // Of many, someone whose name begins with what was typed stands before someone who only has it somewhere.
  const first = all.length > MOST ? await read(accounts().or(`admission_no.ilike.${term},full_name.ilike.${term}%`).limit(MOST + 1).returns<StudentRow[]>()) : []
  const exact = (row: StudentRow) => Number(row.admission_no.toLowerCase() === term.toLowerCase())
  const rows = [...new Map([...first, ...all].map((row) => [row.id, row])).values()].sort((a, b) => exact(b) - exact(a))
  const hits = rows.map((row) => ({
    title: row.full_name,
    detail: list(row.class_name, `admission no. ${row.admission_no}`, row.guardian_name && `guardian ${row.guardian_name}`, row.status !== 'Active' && STUDENT_STATUS_LABEL[row.status]),
    side: Number(row.balance) > 0 ? `Owes ${money(Number(row.balance))}` : undefined,
    href: `/admin/students/${row.id}`,
    more: [{ href: `/fees/student/${row.id}`, label: 'Fees' }],
  }))
  return { hits, exact: rows.length > 0 && exact(rows[0]) === 1 }
}

interface ParentRow { id: string; full_name: string; phone: string | null; student_parents: { relationship: string | null; students: { id: string; full_name: string; classes: { name: string } | null } | null }[] }
async function parents(supabase: Client, text: string): Promise<Hit[]> {
  const accounts = supabase.from('profiles').select('id, full_name, phone, student_parents(relationship, students(id, full_name, classes(name)))').eq('role', 'parent').order('full_name').order('id')
  const rows = await people<ParentRow>(accounts, ['full_name'], 'phone', text)
  return rows.flatMap((row) => row.student_parents.flatMap(({ relationship, students: child }) => (child
    ? [{ title: row.full_name, detail: list(`${relationship || 'Parent'} of ${child.full_name}`, child.classes?.name), side: row.phone ?? undefined, href: `/admin/students/${child.id}` }]
    : [])))
}

interface EmployeeRow { id: string; employee_no: number; full_name: string; job_title: string; phone: string | null; left_on: string | null; profile_id: string | null }
/** Staff records and sign-in accounts. Someone with both is one line. The lists are short, so they are searched here. */
async function staff(supabase: Client, text: string): Promise<Hit[]> {
  const [records, accounts] = await Promise.all([
    read(supabase.from('employees').select('id, employee_no, full_name, job_title, phone, left_on, profile_id').order('full_name').order('id').returns<EmployeeRow[]>()),
    read<StaffAccount>(supabase.rpc('staff_accounts')),
  ])
  const digits = phoneDigits(text)
  const everyone = [
    ...records.map((record) => ({ record, account: accounts.find(({ id }) => id === record.profile_id) })),
    ...accounts.filter(({ id }) => !records.some((record) => record.profile_id === id)).map((account) => ({ record: undefined, account })),
  ]
  const found = everyone.filter(({ record, account }) =>
    matches(text, record?.full_name, record && staffNo(record.employee_no), record?.job_title, record?.phone, account?.full_name, account?.email, account?.phone, account && ROLES[account.role].label)
    || (digits && (hasDigits(record?.phone, digits) || hasDigits(account?.phone, digits))))
  const gone = ({ record, account }: (typeof everyone)[number]) => (record ? !!record.left_on && record.left_on < today() : !account!.is_active)
  return found.sort((a, b) => Number(gone(a)) - Number(gone(b))).map((person) => {
    const { record, account } = person
    const signIn = account && { href: `/admin/staff/${account.id}`, label: 'Sign-in account' }
    const timetable = account?.role === 'teacher' && !gone(person) ? [{ href: `/timetable/teacher/${account.id}`, label: 'Timetable' }] : []
    return record
      ? { title: record.full_name, detail: list(record.job_title, staffNo(record.employee_no), gone(person) && 'has left'), side: record.phone ?? undefined, href: `/staff/${record.id}`, more: [...timetable, ...(signIn ? [signIn] : [])] }
      : { title: account!.full_name, detail: list(ROLES[account!.role].label, account!.email, !account!.is_active && 'account switched off'), side: account!.phone ?? undefined, href: signIn!.href, more: timetable }
  })
}

/** The accountant has no staff records, but sees who teaches and when. */
async function teachers(supabase: Client, text: string): Promise<Hit[]> {
  const digits = phoneDigits(text)
  const rows = await read(supabase.from('profiles').select('id, full_name, phone').eq('role', 'teacher').eq('is_active', true).order('full_name').order('id').returns<{ id: string; full_name: string; phone: string | null }[]>())
  return rows.filter(({ full_name, phone }) => matches(text, full_name, phone) || (digits && hasDigits(phone, digits)))
    .map(({ id, full_name, phone }) => ({ title: full_name, detail: 'Timetable', side: phone ?? undefined, href: `/timetable/teacher/${id}` }))
}

interface ReceiptRow { receipt_no: number; class_name: string; total: number; paid_at: string; reference: string | null; cancelled_at: string | null; students: { full_name: string } | null }
async function receipts(supabase: Client, text: string): Promise<Hit[]> {
  const no = paperNumber(text, 'R'), term = plainWords(text)
  const filter = [no && `receipt_no.eq.${no}`, term.length >= 4 && `reference.ilike.%${term}%`].filter(Boolean).join(',')
  if (!filter) return []
  const rows = await read(supabase.from('receipts').select('receipt_no, class_name, total, paid_at, reference, cancelled_at, students(full_name)').or(filter).order('paid_at', { ascending: false }).order('id').limit(MOST + 1).returns<ReceiptRow[]>())
  return rows.sort((a, b) => Number(b.receipt_no === no) - Number(a.receipt_no === no)).map((row) => ({
    title: `Receipt ${receiptNo(row.receipt_no)}`,
    detail: list(row.students?.full_name, row.class_name, formatDate(row.paid_at), row.reference && `reference ${row.reference}`, row.cancelled_at && 'cancelled'),
    side: money(Number(row.total)),
    href: `/fees/receipts/${row.receipt_no}`,
  }))
}

interface OnlineRow { full_name: string; amount: number; payment_id: string; paid_at: string }
async function online(supabase: Client, text: string): Promise<Hit[]> {
  const term = plainWords(text)
  if (term.length < 4 || /\s/.test(term)) return []
  const rows = await read(supabase.from('online_payment_list').select('full_name, amount, payment_id, paid_at').ilike('payment_id', `%${term}%`).order('paid_at', { ascending: false }).order('id').limit(MOST + 1).returns<OnlineRow[]>())
  return rows.map((row) => ({ title: row.payment_id, detail: list(row.full_name, formatDate(row.paid_at)), side: money(Number(row.amount)), href: address('/fees/online', { q: row.payment_id }) }))
}

interface ExpenseRow { expense_no: number; spent_on: string; category: string; paid_to: string; amount: number; removed_at: string | null }
async function expenses(supabase: Client, text: string): Promise<Hit[]> {
  const rows = () => supabase.from('expenses').select('expense_no, spent_on, category, paid_to, amount, removed_at').order('spent_on', { ascending: false }).order('expense_no', { ascending: false }).limit(MOST + 1)
  const no = paperNumber(text, 'E')
  const [numbered, worded] = await Promise.all([
    no ? read(rows().eq('expense_no', no).returns<ExpenseRow[]>()) : [],
    read(withWords(rows(), ['paid_to', 'category', 'reference', 'note'], text).returns<ExpenseRow[]>()),
  ])
  return [...new Map([...numbered, ...worded].map((row) => [row.expense_no, row])).values()].map((row) => ({
    title: row.paid_to, detail: list(expenseNo(row.expense_no), row.category, formatDate(row.spent_on), row.removed_at && 'removed'), side: money(Number(row.amount)), href: `/fees/expenses/${row.expense_no}`,
  }))
}

interface AdmissionRow { id: string; reference_no: string; applicant_name: string; parent_name: string; phone: string; status: AdmissionStatus; classes: { name: string } | null }
async function applications(supabase: Client, text: string): Promise<Hit[]> {
  const rows = supabase.from('admissions').select('id, reference_no, applicant_name, parent_name, phone, status, classes(name)').order('created_at', { ascending: false }).order('id')
  const found = await people<AdmissionRow>(rows, ['applicant_name', 'parent_name', 'reference_no'], 'phone', text)
  return found.map((row) => ({ title: row.applicant_name, detail: list(row.classes?.name, row.reference_no, `parent ${row.parent_name}`), side: STATUS_LABEL[row.status], href: `/admin/admissions/${row.id}` }))
}

interface CertificateRow { id: string; type: CertificateType; serial_no: string; issued_date: string; name: string; cancelled_at: string | null }
async function certificates(supabase: Client, text: string): Promise<Hit[]> {
  const rows = supabase.from('certificates').select('id, type, serial_no, issued_date, name:details->>name, cancelled_at').order('created_at', { ascending: false }).order('id').limit(MOST + 1)
  const found = await read(withWords(rows, ['serial_no', 'details->>name', 'details->>admission_no', 'details->fields->>event'], text).returns<CertificateRow[]>())
  return found.map((row) => ({ title: row.name, detail: list(CERTIFICATE_LABEL[row.type], row.serial_no, formatDate(row.issued_date), row.cancelled_at && 'cancelled'), href: `/admin/students/certificates/${row.id}` }))
}

interface ClassRow { id: string; name: string; sections: { id: string; section_name: string }[] }
async function classes(supabase: Client, text: string, admin: boolean): Promise<Hit[]> {
  const rows = await read(supabase.from('classes').select('id, name, sections(id, section_name)').order('sort_order').order('name').returns<ClassRow[]>())
  const more = (id: string) => (admin ? [{ href: `/admin/classes/${id}`, label: 'Sections and subjects' }] : [])
  return rows.flatMap(({ id, name, sections }) => (beginsWords(text, name)
    ? [{ title: name, detail: 'Students of the class', href: address('/admin/students', { place: id }), more: more(id) }]
    : sections.filter(({ section_name }) => beginsWords(text, `${name} ${section_name}`)).sort((a, b) => a.section_name.localeCompare(b.section_name))
      .map((section) => ({ title: `${name} ${section.section_name}`, detail: 'Students of the section', href: address('/admin/students', { place: `${id}|${section.id}` }), more: more(id) }))))
}

async function exams(supabase: Client, text: string): Promise<Hit[]> {
  const rows = withWords(supabase.from('exams').select('id, name, results_published, academic_years(name)').order('created_at', { ascending: false }).order('id').limit(MOST + 1), ['name'], text)
  const found = await read(rows.returns<{ id: string; name: string; results_published: boolean; academic_years: { name: string } | null }[]>())
  return found.map((row) => ({ title: row.name, detail: list(row.academic_years?.name, row.results_published && 'results published'), href: `/exams/${row.id}` }))
}

async function holidays(supabase: Client, text: string): Promise<Hit[]> {
  const all = await read(supabase.from('holidays').select('id, name, starts, ends, staff_off').order('starts', { ascending: false }).returns<Holiday[]>())
  return comingHolidays(all, today()).filter(({ name }) => beginsWords(text, name)).map((holiday) => ({ title: holiday.name, detail: holidayDays(holiday), href: '/holidays' }))
}

/** Everything that fits what was typed. It reads as the person who is signed in, so nobody finds what they may not open. */
export async function findAnything(text: string, admin: boolean): Promise<HitGroup[]> {
  // Only signs such as * or %, which would otherwise fit everything.
  if (!/[\p{L}\p{N}]/u.test(text)) return []
  const supabase = await createClient()
  const [found, ...others] = await Promise.all([
    students(supabase, text),
    parents(supabase, text).then((hits) => group('Parents', hits)),
    admin ? staff(supabase, text).then((hits) => group('Staff', hits)) : teachers(supabase, text).then((hits) => group('Teachers', hits)),
    receipts(supabase, text).then((hits) => group('Receipts', hits)),
    online(supabase, text).then((hits) => group('Online payments', hits)),
    expenses(supabase, text).then((hits) => group('Expenses', hits)),
    applications(supabase, text).then((hits) => group('Applications', hits)),
    certificates(supabase, text).then((hits) => group('Certificates', hits)),
    classes(supabase, text, admin).then((hits) => group('Classes', hits)),
    exams(supabase, text).then((hits) => group('Exams', hits)),
    holidays(supabase, text).then((hits) => group('Holidays', hits)),
  ])
  // A bare number is more likely the one of a receipt or an expense, unless a student has exactly that admission number.
  const paper = (name: string) => name === 'Receipts' || name === 'Expenses'
  const number = /^\d+$/.test(text) && !found.exact, pupils = group('Students', found.hits)
  const groups = number ? [...others.filter(({ name }) => paper(name)), pupils, ...others.filter(({ name }) => !paper(name))] : [pupils, ...others]
  return groups.filter(({ hits }) => hits.length)
}
