import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { StaffLeave } from '@/app/leave/staff-leave'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'

export const metadata: Metadata = { title: 'Staff leave' }

/** HR follows the leave of everyone here. The super admin decides it under Leave. */
export default async function StaffLeavePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, { page }] = await Promise.all([getSession(), searchParams])
  if (session?.role === 'super_admin') redirect('/leave')
  return <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6"><StaffLeave now={today()} page={typeof page === 'string' && /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1} path="/staff/leave" decides={false} /></main>
}
