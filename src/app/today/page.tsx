import type { Metadata } from 'next'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { AccountantDashboard } from './accountant'
import { AdminDashboard } from './admin'
import { HrDashboard } from './hr'
import { TeacherDashboard } from './teacher'

export const metadata: Metadata = { title: 'Dashboard' }

/** The first screen after signing in, made for the work of each role. Every figure leads to the screen it comes from. */
export default async function DashboardPage() {
  const session = await getSession(), now = today()
  if (session?.role === 'accountant') return <AccountantDashboard now={now} />
  if (session?.role === 'hr') return <HrDashboard now={now} />
  if (session?.role === 'teacher') return <TeacherDashboard now={now} me={session.id} />
  return <AdminDashboard now={now} />
}
