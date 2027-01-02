import type { AppRole } from './session'

export interface MenuLink {
  href: string
  label: string
}
export type MenuItem = MenuLink | { label: string; links: MenuLink[] }

const DASHBOARD = { href: '/today', label: 'Dashboard' }
const REPORTS = { href: '/reports', label: 'Reports' }
const ATTENDANCE = { href: '/attendance', label: 'Attendance' }
const TIMETABLE = { href: '/timetable', label: 'Timetable' }
const HOMEWORK = { href: '/homework', label: 'Homework' }
const QUIZZES = { href: '/quizzes', label: 'Practice quizzes' }
const EXAMS = { href: '/exams', label: 'Exams' }
const REMARKS = { href: '/remarks', label: 'Remarks' }
const MEETINGS = { href: '/meetings', label: 'Parent-teacher meetings' }
const LEAVE = { href: '/leave', label: 'Leave' }
const STAFF = { href: '/staff', label: 'Staff records' }
const PAYROLL = { href: '/payroll', label: 'Payroll' }
/** What concerns the person who is signed in. */
const MINE = { label: 'For you', links: [{ href: '/leave', label: 'Your leave' }, { href: '/payslips', label: 'Your payslips' }] }

const LISTS = { href: '/messages', label: 'WhatsApp lists' }

const STUDENTS = {
  label: 'Students',
  links: [
    { href: '/admin/students', label: 'All students' },
    { href: '/admin/admissions', label: 'Admissions' },
    { href: '/admin/students/accounts', label: 'Sign-in accounts' },
    { href: '/admin/students/id-cards', label: 'ID cards' },
    { href: '/admin/students/certificates', label: 'Certificates' },
    { href: '/admin/students/merit', label: 'Merit students' },
  ],
}
const FEES = {
  label: 'Fees',
  links: [
    { href: '/fees', label: 'Student fees' },
    { href: '/fees/collection', label: 'Collection' },
    { href: '/fees/bills', label: 'Make bills' },
    { href: '/fees/reminders', label: 'Reminders' },
    { href: '/fees/online', label: 'Online payments' },
    { href: '/fees/structure', label: 'Fee amounts' },
    { href: '/fees/expenses', label: 'Expenses' },
  ],
}

/** What is used every day stands in the bar itself. The rest is grouped by the work it belongs to, so that the bar keeps to one line. */
const MENUS: Partial<Record<AppRole, MenuItem[]>> = {
  super_admin: [
    DASHBOARD,
    ATTENDANCE,
    STUDENTS,
    { label: 'Teaching', links: [TIMETABLE, HOMEWORK, QUIZZES, EXAMS, REMARKS, MEETINGS] },
    FEES,
    REPORTS,
    { label: 'Staff', links: [STAFF, PAYROLL, { href: '/admin/staff', label: 'Sign-in accounts' }, LEAVE, { href: '/timetable/cover', label: 'Substitutes' }] },
    {
      label: 'School',
      links: [
        { href: '/admin/classes', label: 'Classes' },
        { href: '/admin/settings/timings', label: 'School timings' },
        { href: '/holidays', label: 'Holidays' },
        LISTS,
        { href: '/admin/website/details', label: 'School details' },
        { href: '/admin/website', label: 'Website' },
        { href: '/admin/settings/colours', label: 'Colours' },
        { href: '/admin/settings/certificates', label: 'Certificate designs' },
        { href: '/admin/settings/internet', label: 'Internet access' },
        { href: '/admin/settings/backups', label: 'Backups' },
        { href: '/admin/setup', label: 'Setup checklist' },
        { href: '/admin/settings/demo', label: 'Demo data' },
      ],
    },
  ],
  accountant: [DASHBOARD, { ...STUDENTS, links: [...STUDENTS.links, LISTS] }, FEES, REPORTS, ATTENDANCE, TIMETABLE, EXAMS, MINE],
  hr: [DASHBOARD, STAFF, PAYROLL, { href: '/staff/leave', label: 'Staff leave' }, { href: '/holidays', label: 'Holidays' }, MINE],
  teacher: [DASHBOARD, ATTENDANCE, TIMETABLE, HOMEWORK, { href: '/quizzes', label: 'Quizzes' }, { label: 'Exams', links: [{ href: '/exams', label: 'Exams and marks' }, REMARKS, MEETINGS] }, MINE],
}

export const staffMenu = (role: AppRole): MenuItem[] => MENUS[role] ?? []

/** The link a page belongs to. The longest one wins, so /fees/expenses/new is under Expenses and not under Student fees. */
export function currentLink(menu: MenuItem[], path: string): string | null {
  const within = menu.flatMap((item) => ('links' in item ? item.links : [item])).map(({ href }) => href).filter((href) => path === href || path.startsWith(`${href}/`))
  return within.sort((a, b) => b.length - a.length)[0] ?? null
}
