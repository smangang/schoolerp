import Link from 'next/link'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { getSetup } from '@/lib/setup-data'
import { getSchoolName, getSession, type AppRole } from '@/lib/session'
import { BackupWarning } from './backup-warning'
import { CoverNotice, MyCoverNotice } from './cover-notice'
import { LeaveNotice } from './leave-notice'
import { MeetingNotice } from './meeting-notice'
import { SetupFloat } from './setup-float'
import { StaffNav } from './staff-nav'

const LINKS: { href: string; label: string; roles: AppRole[] }[] = [
  { href: '/today', label: 'Today', roles: ['super_admin'] },
  { href: '/admin/admissions', label: 'Admissions', roles: ['super_admin', 'accountant'] },
  { href: '/admin/students', label: 'Students', roles: ['super_admin', 'accountant'] },
  { href: '/fees', label: 'Fees', roles: ['super_admin', 'accountant'] },
  { href: '/attendance', label: 'Attendance', roles: ['super_admin', 'accountant', 'teacher'] },
  { href: '/timetable', label: 'Timetable', roles: ['super_admin', 'accountant', 'teacher'] },
  { href: '/homework', label: 'Homework', roles: ['super_admin', 'teacher'] },
  // The super admin's row is full, so for them Homework links to the quizzes, each student's record to the remarks, Staff to the leave, and Exams to the meetings.
  { href: '/quizzes', label: 'Quizzes', roles: ['teacher'] },
  { href: '/remarks', label: 'Remarks', roles: ['teacher'] },
  { href: '/exams', label: 'Exams', roles: ['super_admin', 'accountant', 'teacher'] },
  { href: '/leave', label: 'Leave', roles: ['accountant', 'teacher'] },
  { href: '/admin/classes', label: 'Classes', roles: ['super_admin'] },
  { href: '/admin/website', label: 'Website', roles: ['super_admin'] },
  { href: '/admin/staff', label: 'Staff', roles: ['super_admin'] },
  { href: '/admin/settings/internet', label: 'Internet', roles: ['super_admin'] },
  { href: '/admin/settings/backups', label: 'Backups', roles: ['super_admin'] },
]

/** The bar at the top of every staff screen. Sends away anyone whose role is not listed. */
export async function StaffShell({ roles, notices = true, children }: { roles: AppRole[]; notices?: boolean; children: React.ReactNode }) {
  const session = await getSession()
  const role = session?.role
  if (!role || !roles.includes(role)) redirect('/portal')
  if (session.mustChangePassword) redirect('/portal/password')
  const setup = role === 'super_admin' ? await getSetup() : null
  return (
    <>
      <header className="bg-primary text-primary-foreground print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 pt-2 sm:px-6">
          <Link href="/" title="View website" className="truncate text-xl font-bold underline-offset-4 [font-stretch:115%] hover:underline">{await getSchoolName()}</Link>
          <form action={signOut} className="flex items-center gap-3">
            <Link href="/portal/password" title="Change your password" className="max-w-28 truncate underline-offset-4 hover:underline sm:max-w-none">{session.name}</Link>
            <Button variant="ghost" size="sm">Sign out</Button>
          </form>
        </div>
        <StaffNav links={LINKS.filter((link) => link.roles.includes(role)).map(({ href, label }) => ({ href, label }))} />
      </header>
      {role === 'super_admin' && <><BackupWarning />{notices && <><LeaveNotice /><CoverNotice /></>}</>}
      {role === 'teacher' && <><MyCoverNotice /><MeetingNotice /></>}
      {children}
      {setup && !setup.finished_at && <SetupFloat facts={setup} />}
    </>
  )
}
