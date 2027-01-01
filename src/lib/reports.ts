import { type AttendanceStatus } from './attendance.ts'
import { share, type Chart, type Part, type Unit } from './charts.ts'
import { formatDate, today } from './dates.ts'
import { monthsBack } from './expenses.ts'
import { MODE_LABEL, monthName, sum, type PaymentMode } from './fees.ts'
import { addDays } from './homework.ts'
import type { Sheet } from './xlsx.ts'

export const REPORTS = {
  money: { title: 'Fees and spending', about: 'What came in, what was spent and what is left over, by month and by kind.' },
  dues: { title: 'Unpaid fees', about: 'What is owed today by each class, and for how long it has been overdue.', asOfToday: true },
  students: { title: 'Students and admissions', about: 'Boys and girls in each class today, new applications and students who left.' },
  attendance: { title: 'Attendance', about: 'The share of students in school, over time and in each section.' },
  exams: { title: 'Exam results', about: 'Averages and passes for exams whose results were published in the chosen days.' },
  owing: { title: 'Students who owe fees', about: 'A list for the office, with names, parents and phone numbers.', names: true, asOfToday: true },
} satisfies Record<string, { title: string; about: string; names?: boolean; asOfToday?: boolean }>
export type ReportKey = keyof typeof REPORTS
export const REPORT_KEYS = Object.keys(REPORTS) as ReportKey[]
/** What a meeting of the board usually needs: totals, and nobody's name. */
export const BOARD: ReportKey[] = ['money', 'dues', 'students', 'attendance', 'exams']
export const isReport = (key: string): key is ReportKey => Object.hasOwn(REPORTS, key)
/** Those asked for, each once and always in the same order. */
export const pickReports = (asked: string[]): ReportKey[] => REPORT_KEYS.filter((key) => asked.includes(key))

export interface Figure { label: string; value: number | null; unit: Unit; note?: string }
export type Table = Sheet & { /** When the name of the sheet does not read well above it. */ title?: string; /** Too long for paper. */ excelOnly?: boolean }
export interface Report { key: ReportKey; title: string; figures: Figure[]; charts: Chart[]; tables: Table[]; /** Said instead, when there is nothing to show. */ empty?: string }

export interface Days { from: string; to: string }
export const daysText = ({ from, to }: Days) => (from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`)
/** What is owed is known for today only, so the chosen days say nothing about it. */
export const asOfToday = (key: ReportKey) => 'asOfToday' in REPORTS[key]
/** The days that a file or page of these reports is about. */
export const daysOf = (keys: ReportKey[], days: Days, now = today()): Days => (keys.every(asOfToday) ? { from: now, to: now } : days)

/** The choices above the reports. The school year is left out until one is set. */
export function periods(year: { name: string; start_date: string } | null, now = today()): (Days & { name: string })[] {
  const month = `${now.slice(0, 7)}-01`, before = addDays(month, -1)
  return [
    ...(year && year.start_date <= now ? [{ name: `School year ${year.name}`, from: year.start_date, to: now }] : []),
    { name: 'This month', from: month, to: now }, { name: 'Last month', from: `${before.slice(0, 7)}-01`, to: before },
    { name: 'Last 3 months', from: monthsBack(3, now), to: now }, { name: 'Last 12 months', from: monthsBack(12, now), to: now },
  ]
}

export interface Total { name: string; total: number }
export interface MoneyData {
  receipts: number
  months: { month: string; fees: number; spent: number }[]
  modes: { name: PaymentMode; total: number }[]
  heads: Total[]
  categories: Total[]
  billed: { due: number; discount: number; paid: number; balance: number }
}
export interface DuesData { classes: { name: string; students: number; balance: number; overdue: number }[]; ages: { not_due: number; month: number; quarter: number; older: number } }
export type AdmissionStatus = 'Inquiry' | 'Applied' | 'Test_Scheduled' | 'Approved' | 'Rejected'
export interface StudentsData { classes: { name: string; sections: number; boys: number; girls: number; other: number }[]; admissions: Partial<Record<AdmissionStatus, number>>; left: number }
type Counts = { present: number; late: number; absent: number; excused: number }
export interface AttendanceData { days: (Counts & { day: string })[]; sections: (Counts & { name: string; class_name: string; days: number })[] }
export interface ExamData {
  id: string
  name: string
  term: string
  published_at: string
  pass_percent: number
  sections: { name: string; class_name: string; students: number; complete: number; passed: number; average: number | null; best: number | null }[]
  subjects: { name: string; average: number }[]
  grades: { name: string; students: number }[]
}
export interface Owing { full_name: string; admission_no: string; class_name: string; guardian_name: string | null; guardian_phone: string | null; balance: number; overdue: number; overdue_since: string | null }

const parts = (rows: Total[]): Part[] => rows.map(({ name, total }) => ({ name, value: total }))
const SHORT_MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' })
const SHORT_DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const shortMonth = (month: string) => SHORT_MONTH.format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`))
const shortDay = (day: string) => SHORT_DAY.format(new Date(`${day}T00:00:00Z`))

export const moneyChart = (months: MoneyData['months']): Chart => ({
  kind: 'columns', title: 'Fees and spending by month', unit: 'money', labels: months.map(({ month }) => shortMonth(month)),
  series: [{ name: 'Fees taken', tone: 1, values: months.map(({ fees }) => fees) }, { name: 'Spent', tone: 2, values: months.map(({ spent }) => spent) }],
})
export const modesChart = (modes: MoneyData['modes']): Chart => ({ kind: 'donut', title: 'How fees were paid', unit: 'money', parts: modes.map(({ name, total }) => ({ name: MODE_LABEL[name], value: total })) })
export const headsChart = (heads: Total[]): Chart => ({ kind: 'donut', title: 'What fees were for', unit: 'money', parts: parts(heads) })
export const spendingChart = (categories: Total[]): Chart => ({ kind: 'donut', title: 'What money was spent on', unit: 'money', parts: parts(categories) })
export const duesChart = (classes: DuesData['classes']): Chart => ({ kind: 'bars', title: 'Unpaid fees by class', unit: 'money', rows: classes.map(({ name, balance }) => ({ name, value: balance })) })
export const agesChart = ({ not_due, month, quarter, older }: DuesData['ages']): Chart => ({
  kind: 'donut', title: 'How long fees are overdue', unit: 'money',
  parts: [{ name: 'Not due yet', value: not_due, tone: 'quiet' }, { name: 'Up to 30 days', value: month, tone: 4 }, { name: '31 to 90 days', value: quarter, tone: 2 }, { name: 'More than 90 days', value: older, tone: 'closed' }],
})
export const classesChart = (classes: StudentsData['classes']): Chart => ({ kind: 'bars', title: 'Students in each class', unit: 'number', rows: classes.map(({ name, boys, girls, other }) => ({ name, value: boys + girls + other })) })

const marked = (row: Counts) => row.present + row.late + row.absent + row.excused
/** Late counts as attended, as everywhere in the portal. Null before the first mark. */
export const inSchool = (row: Counts): number | null => (marked(row) ? share(row.present + row.late, marked(row)) : null)
export const addCounts = (rows: Counts[]): Counts => rows.reduce<Counts>((all, row) => ({ present: all.present + row.present, late: all.late + row.late, absent: all.absent + row.absent, excused: all.excused + row.excused }), { present: 0, late: 0, absent: 0, excused: 0 })

/** More days than this are shown by month. */
const MOST_DAYS = 45
export function attendanceChart(days: AttendanceData['days']): Chart {
  const base = { title: 'Students in school', unit: 'percent' as const }
  if (days.length <= MOST_DAYS) return { ...base, kind: 'line', labels: days.map(({ day }) => shortDay(day)), series: [{ name: 'In school', tone: 'main', values: days.map(inSchool) }] }
  const months = [...new Set(days.map(({ day }) => day.slice(0, 7)))]
  return { ...base, kind: 'columns', labels: months.map(shortMonth), series: [{ name: 'In school', tone: 'main', values: months.map((month) => inSchool(addCounts(days.filter(({ day }) => day.startsWith(month))))) }] }
}
export const sectionsChart = (sections: AttendanceData['sections']): Chart => ({ kind: 'bars', title: 'Attendance by section', unit: 'percent', most: 100, rows: sections.map((row) => ({ name: row.name, value: inSchool(row) ?? 0 })) })
const STATUS_TONE: Record<AttendanceStatus, Part['tone']> = { Present: 'open', Late: 'wait', Absent: 'closed', Excused: 'quiet' }
export const statusChart = (counts: Counts, title = 'Present, late and absent'): Chart => ({
  kind: 'donut', title, unit: 'number',
  parts: [{ name: 'Present', value: counts.present, tone: STATUS_TONE.Present }, { name: 'Late', value: counts.late, tone: STATUS_TONE.Late }, { name: 'Absent', value: counts.absent, tone: STATUS_TONE.Absent }, { name: 'On leave', value: counts.excused, tone: STATUS_TONE.Excused }],
})

export const examChart = ({ name, term, sections }: ExamData): Chart => ({
  kind: 'bars', title: `${name}: average by section`, note: term, unit: 'percent', most: 100,
  rows: sections.flatMap(({ name, average }) => (average === null ? [] : [{ name, value: average }])),
})
export const subjectsChart = ({ name, term, subjects }: ExamData): Chart => ({ kind: 'bars', title: `${name}: average by subject`, note: term, unit: 'percent', most: 100, rows: subjects.map(({ name, average }) => ({ name, value: average })) })

export function moneyReport(data: MoneyData): Report {
  const fees = sum(data.months.map(({ fees }) => fees)), spent = sum(data.months.map(({ spent }) => spent)), { due, discount, paid, balance } = data.billed
  return {
    key: 'money', title: REPORTS.money.title,
    figures: [
      { label: 'Fees taken', value: fees, unit: 'money', note: data.receipts === 1 ? '1 receipt' : `${data.receipts} receipts` },
      { label: 'Spent', value: spent, unit: 'money' },
      { label: 'Left over', value: sum([fees, -spent]), unit: 'money' },
      { label: 'Due bills paid', value: due - discount > 0 ? share(paid, due - discount) : null, unit: 'percent', note: 'Bills that fell due in these days' },
    ],
    charts: [...(data.months.length > 1 ? [moneyChart(data.months)] : []), modesChart(data.modes), headsChart(data.heads), spendingChart(data.categories)],
    tables: [
      { name: 'Money by month', columns: [{ name: 'Month', width: 18 }, { name: 'Fees taken (₹)', kind: 'money', total: true }, { name: 'Spent (₹)', kind: 'money', total: true }, { name: 'Left over (₹)', kind: 'money', total: true }],
        rows: data.months.map(({ month, fees, spent }) => [monthName(month), fees, spent, sum([fees, -spent])]) },
      { name: 'What fees were for', columns: [{ name: 'Fee', width: 30 }, { name: 'Amount (₹)', kind: 'money', total: true }], rows: data.heads.map(({ name, total }) => [name, total]) },
      { name: 'How fees were paid', columns: [{ name: 'Paid by', width: 20 }, { name: 'Amount (₹)', kind: 'money', total: true }], rows: data.modes.map(({ name, total }) => [MODE_LABEL[name], total]) },
      { name: 'Spending by kind', columns: [{ name: 'Kind', width: 30 }, { name: 'Amount (₹)', kind: 'money', total: true }], rows: data.categories.map(({ name, total }) => [name, total]) },
      { name: 'Bills due in these days', columns: [{ name: 'Billed (₹)', kind: 'money' }, { name: 'Discounts (₹)', kind: 'money' }, { name: 'Paid so far (₹)', kind: 'money' }, { name: 'Still owed (₹)', kind: 'money' }], rows: due ? [[due, discount, paid, balance]] : [] },
    ],
  }
}

export function duesReport({ classes, ages }: DuesData): Report {
  const overdue = sum(classes.map((row) => row.overdue))
  return {
    key: 'dues', title: REPORTS.dues.title, ...(classes.length ? {} : { empty: 'Nobody owes any fees.' }),
    figures: [
      { label: 'Owed in all', value: sum(classes.map(({ balance }) => balance)), unit: 'money' },
      { label: 'Overdue', value: overdue, unit: 'money' },
      { label: 'Students who owe', value: classes.reduce((all, { students }) => all + students, 0), unit: 'number' },
    ],
    charts: [duesChart(classes), agesChart(ages)],
    tables: [
      { name: 'Unpaid fees by class', columns: [{ name: 'Class', width: 20 }, { name: 'Students', kind: 'number', total: true }, { name: 'Owed (₹)', kind: 'money', total: true }, { name: 'Of that overdue (₹)', kind: 'money', total: true, width: 20 }], rows: classes.map(({ name, students, balance, overdue }) => [name, students, balance, overdue]) },
      { name: 'How long overdue', columns: [{ name: 'Overdue for', width: 22 }, { name: 'Amount (₹)', kind: 'money', total: true }], rows: [['Not due yet', ages.not_due], ['Up to 30 days', ages.month], ['31 to 90 days', ages.quarter], ['More than 90 days', ages.older]] },
    ],
  }
}

const ADMISSION: Record<AdmissionStatus, string> = { Inquiry: 'New', Applied: 'Applied', Test_Scheduled: 'Test arranged', Approved: 'Approved', Rejected: 'Not accepted' }
export function studentsReport({ classes, admissions, left }: StudentsData): Report {
  const add = (of: (row: StudentsData['classes'][number]) => number) => classes.reduce((all, row) => all + of(row), 0)
  const boys = add((row) => row.boys), girls = add((row) => row.girls), other = add((row) => row.other)
  const asked = (Object.keys(ADMISSION) as AdmissionStatus[]).map((status) => ({ name: ADMISSION[status], value: admissions[status] ?? 0 })).filter(({ value }) => value)
  return {
    key: 'students', title: REPORTS.students.title,
    figures: [
      { label: 'Students today', value: boys + girls + other, unit: 'number' }, { label: 'Girls', value: girls, unit: 'number' }, { label: 'Boys', value: boys, unit: 'number' },
      { label: 'Applications', value: asked.reduce((all, { value }) => all + value, 0), unit: 'number', note: 'Received in these days' }, { label: 'Left the school', value: left, unit: 'number', note: 'Transfer certificates in these days' },
    ],
    charts: [classesChart(classes), { kind: 'donut', title: 'Girls and boys', unit: 'number', parts: [{ name: 'Girls', value: girls, tone: 1 }, { name: 'Boys', value: boys, tone: 2 }, { name: 'Other or not given', value: other, tone: 'quiet' }] },
      ...(asked.length ? [{ kind: 'bars', title: 'Applications received', unit: 'number', rows: asked } satisfies Chart] : [])],
    tables: [
      { name: 'Students by class', columns: [{ name: 'Class', width: 20 }, { name: 'Sections', kind: 'number', total: true }, { name: 'Girls', kind: 'number', total: true }, { name: 'Boys', kind: 'number', total: true }, { name: 'Other or not given', kind: 'number', total: true, width: 18 }, { name: 'Students', kind: 'number', total: true }],
        rows: classes.map(({ name, sections, girls, boys, other }) => [name, sections, girls, boys, other, girls + boys + other]) },
      { name: 'Applications', columns: [{ name: 'Stage', width: 20 }, { name: 'Applications', kind: 'number', total: true, width: 14 }], rows: asked.map(({ name, value }) => [name, value]) },
    ],
  }
}

export function attendanceReport({ days, sections }: AttendanceData): Report {
  const all = addCounts(days)
  const counts = [{ name: 'Present', kind: 'number' }, { name: 'Late', kind: 'number' }, { name: 'Absent', kind: 'number' }, { name: 'On leave', kind: 'number' }, { name: 'In school (%)', kind: 'number', width: 14 }] as const
  const line = (row: Counts) => [row.present, row.late, row.absent, row.excused, inSchool(row)]
  return {
    key: 'attendance', title: REPORTS.attendance.title, ...(days.length ? {} : { empty: 'No attendance was marked in these days.' }),
    figures: [
      { label: 'In school on average', value: inSchool(all), unit: 'percent' }, { label: 'Days marked', value: days.length, unit: 'number' },
      { label: 'Absent, each day', value: days.length ? Math.round((all.absent / days.length) * 10) / 10 : null, unit: 'number', note: 'Students, on average' },
      { label: 'Late, each day', value: days.length ? Math.round((all.late / days.length) * 10) / 10 : null, unit: 'number', note: 'Students, on average' },
    ],
    charts: [attendanceChart(days), statusChart(all), sectionsChart(sections)],
    tables: [
      { name: 'Attendance by section', columns: [{ name: 'Section', width: 20 }, { name: 'Days marked', kind: 'number', width: 13 }, ...counts], rows: sections.map((row) => [row.name, row.days, ...line(row)]) },
      { name: 'Attendance by day', excelOnly: true, columns: [{ name: 'Day', kind: 'date' }, ...counts], rows: days.map((row) => [row.day, ...line(row)]) },
    ],
  }
}

export function examsReport(exams: ExamData[]): Report {
  const add = (of: (row: ExamData['sections'][number]) => number) => exams.reduce((all, { sections }) => all + sections.reduce((some, row) => some + of(row), 0), 0)
  const complete = add((row) => row.complete)
  return {
    key: 'exams', title: REPORTS.exams.title, ...(exams.length ? {} : { empty: 'No exam results were published in these days.' }),
    figures: [
      { label: 'Exams published', value: exams.length, unit: 'number' }, { label: 'Passed', value: complete ? share(add((row) => row.passed), complete) : null, unit: 'percent', note: 'Of complete results' },
      { label: 'Average', value: complete ? share(add((row) => (row.average ?? 0) * row.complete), complete * 100) : null, unit: 'percent', note: 'Of complete results' },
    ],
    charts: exams.flatMap((exam): Chart[] => [examChart(exam), subjectsChart(exam), { kind: 'columns', title: `${exam.name}: students with each grade`, note: exam.term, unit: 'number', labels: exam.grades.map(({ name }) => name), series: [{ name: 'Students', tone: 'main', values: exam.grades.map(({ students }) => students) }] }]),
    // The number keeps the names apart when Excel cuts them to 31 letters.
    tables: exams.map(({ name, term, sections }, i) => ({
      name: `${i + 1} ${name}, ${term}`, title: `${name}, ${term}`,
      columns: [{ name: 'Section', width: 20 }, { name: 'Students', kind: 'number', total: true }, { name: 'Complete', kind: 'number', total: true }, { name: 'Passed', kind: 'number', total: true }, { name: 'Passed (%)', kind: 'number', width: 12 }, { name: 'Average (%)', kind: 'number', width: 12 }, { name: 'Highest (%)', kind: 'number', width: 12 }],
      rows: sections.map((row) => [row.name, row.students, row.complete, row.passed, row.complete ? share(row.passed, row.complete) : null, row.average, row.best]),
    })),
  }
}

export function owingReport(rows: Owing[]): Report {
  return {
    key: 'owing', title: REPORTS.owing.title, ...(rows.length ? {} : { empty: 'Nobody owes any fees.' }),
    figures: [{ label: 'Students who owe', value: rows.length, unit: 'number' }, { label: 'Owed in all', value: sum(rows.map(({ balance }) => balance)), unit: 'money' }, { label: 'Overdue', value: sum(rows.map(({ overdue }) => overdue)), unit: 'money' }],
    charts: [],
    tables: [{
      name: 'Students who owe fees',
      columns: [{ name: 'Name', width: 28 }, { name: 'Admission no.', width: 15 }, { name: 'Class', width: 14 }, { name: 'Parent', width: 24 }, { name: 'Phone', width: 16 }, { name: 'Owed (₹)', kind: 'money', total: true }, { name: 'Overdue (₹)', kind: 'money', total: true }, { name: 'Overdue since', kind: 'date', width: 14 }],
      rows: rows.map((row) => [row.full_name, row.admission_no, row.class_name, row.guardian_name, row.guardian_phone, row.balance, row.overdue || null, row.overdue_since]),
    }],
  }
}

/** All reports in one workbook: the main figures first, then every table on a sheet of its own. */
export function reportSheets(reports: Report[], days: Days, now = today()): Sheet[] {
  return [{
    name: 'Summary',
    columns: [{ name: 'Report', width: 26 }, { name: 'Figure', width: 24 }, { name: 'Amount (₹)', kind: 'money' }, { name: 'Number', kind: 'number', width: 12 }, { name: 'Percent', kind: 'number', width: 12 }, { name: 'Note', width: 38 }],
    rows: [['Days', daysText(days)], ...reports.flatMap(({ key, title, figures }) => figures.map(({ label, value, unit, note }) => [title, label, unit === 'money' ? value : null, unit === 'number' ? value : null, unit === 'percent' ? value : null, asOfToday(key) ? [note, `On ${formatDate(now)}`].filter(Boolean).join('. ') : note]))],
  }, ...reports.flatMap(({ tables }) => tables)]
}
