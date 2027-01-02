import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { StaffLeave } from '@/app/leave/staff-leave'
import { today } from '@/lib/dates'
import { readPage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'

export const metadata: Metadata = { title: 'Staff leave' }

/** HR follows the leave of everyone here. The super admin decides it under Leave. */
export default async function StaffLeavePage({ searchParams }: { searchParams: Promise<Query> }) {
  const [session, query] = await Promise.all([getSession(), searchParams])
  if (session?.role === 'super_admin') redirect('/leave')
  return <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6"><StaffLeave now={today()} page={readPage(query)} path="/staff/leave" decides={false} /></main>
}
