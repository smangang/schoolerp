import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { COMMON_DAY } from '@/lib/timetable'
import { getPeriods } from '../data'
import { PeriodForm } from './period-form'

export const metadata: Metadata = { title: 'Period times' }

export default async function PeriodsPage() {
  if ((await getSession())?.role !== 'super_admin') redirect('/timetable')
  const periods = await getPeriods()
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/timetable" className="text-primary underline underline-offset-4">All timetables</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Period times</h1>
      <p className="mb-6 max-w-2xl text-muted-foreground">These are the same for every class and day. Leave a gap between two periods for a break. {!periods.length && 'Below is a common school day to start from.'}</p>
      <PeriodForm saved={periods.length > 0} initial={periods.length ? periods.map(({ start_time, end_time }) => ({ start: start_time.slice(0, 5), end: end_time.slice(0, 5) })) : COMMON_DAY} />
    </main>
  )
}
