import type { Metadata } from 'next'
import { today } from '@/lib/dates'
import { readPage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { MyLeave } from './my-leave'
import { StaffLeave } from './staff-leave'

export const metadata: Metadata = { title: 'Leave' }

/** Staff ask for leave here, and the super admin decides here. */
export default async function LeavePage({ searchParams }: { searchParams: Promise<Query> }) {
  const [session, query] = await Promise.all([getSession(), searchParams])
  const page = readPage(query)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      {session?.role === 'super_admin' ? <StaffLeave now={today()} page={page} /> : <MyLeave staff={session!.id} now={today()} page={page} />}
    </main>
  )
}
