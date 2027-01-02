import Link from 'next/link'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { searchPages } from '@/lib/quick-search'
import { getSetup } from '@/lib/setup-data'
import { getSchoolName, getSession, type AppRole } from '@/lib/session'
import { staffMenu } from '@/lib/staff-menu'
import { BackupWarning } from './backup-warning'
import { CoverNotice, MyCoverNotice } from './cover-notice'
import { LeaveNotice } from './leave-notice'
import { MeetingNotice } from './meeting-notice'
import { ModeSwitch } from './mode-switch'
import { QuickSearch } from './quick-search'
import { SetupFloat } from './setup-float'
import { StaffNav } from './staff-nav'

/** The bar at the top of every staff screen. Sends away anyone whose role is not listed. */
export async function StaffShell({ roles, notices = true, children }: { roles: AppRole[]; notices?: boolean; children: React.ReactNode }) {
  const session = await getSession()
  const role = session?.role
  if (!role || !roles.includes(role)) redirect('/portal')
  if (session.mustChangePassword) redirect('/portal/password')
  const setup = role === 'super_admin' ? await getSetup() : null
  return (
    <>
      <header className="bg-bar text-bar-foreground print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 pt-2 sm:px-6">
          <Link href="/" title="View website" className="truncate text-xl font-bold underline-offset-4 [font-stretch:115%] hover:underline">{await getSchoolName()}</Link>
          <div className="flex items-center gap-1 sm:gap-3">
            {(role === 'super_admin' || role === 'accountant') && <QuickSearch pages={searchPages(staffMenu(role), role)} />}
            <form action={signOut} className="flex items-center gap-1 sm:gap-3">
              <ModeSwitch />
              <Link href="/portal/password" title="Change your password" className="max-w-16 truncate underline-offset-4 hover:underline sm:max-w-none">{session.name}</Link>
              <Button variant="ghost" size="sm">Sign out</Button>
            </form>
          </div>
        </div>
        <StaffNav menu={staffMenu(role)} />
      </header>
      {role === 'super_admin' && <><BackupWarning />{notices && <><LeaveNotice /><CoverNotice /></>}</>}
      {role === 'teacher' && <><MyCoverNotice /><MeetingNotice /></>}
      {children}
      {setup && !setup.finished_at && <SetupFloat facts={setup} />}
    </>
  )
}
