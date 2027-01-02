import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getPeriods } from '@/app/timetable/data'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { getTimings } from '@/lib/timing-data'
import { firstTimings, timingOn } from '@/lib/timings'
import { TimingsForm } from './timings-form'

export const metadata: Metadata = { title: 'School timings' }

export default async function TimingsPage() {
  if ((await getSession())?.role !== 'super_admin') redirect('/timetable')
  const [timings, periods] = await Promise.all([getTimings(), getPeriods()])
  const initial = timings.length ? timings : firstTimings(periods.length ? periods.map(({ start_time, end_time }) => ({ start: start_time.slice(0, 5), end: end_time.slice(0, 5) })) : undefined)
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">School timings</h1>
      <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">
        These are the same for every class and day. Each set is used from its date every year until the next one starts, in the timetables, for the staff and on the website.
        {!timings.length && ' Nothing is saved yet. Below are common times to start from.'}
      </p>
      <TimingsForm initial={initial} saved={timings.length > 0} current={timingOn(timings, today())?.name} />
    </main>
  )
}
