import type { Metadata } from 'next'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { MyLeave } from './my-leave'
import { StaffLeave } from './staff-leave'

export const metadata: Metadata = { title: 'Leave' }

/** Staff ask for leave here, and the super admin decides here. */
export default async function LeavePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, query] = await Promise.all([getSession(), searchParams])
  const page = typeof query.page === 'string' && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      {session?.role === 'super_admin' ? <StaffLeave now={today()} page={page} /> : <MyLeave staff={session!.id} now={today()} />}
    </main>
  )
}
