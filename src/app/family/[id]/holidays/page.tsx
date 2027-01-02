import type { Metadata } from 'next'
import { CalendarLinks } from '@/app/holidays/calendar'
import { today } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { comingHolidays, holidayDays } from '@/lib/holidays'
import { getChild } from '../../data'

export const metadata: Metadata = { title: 'Holidays' }

export default async function FamilyHolidays({ params }: { params: Promise<{ id: string }> }) {
  await getChild((await params).id)
  const coming = comingHolidays(await getHolidays(), today())
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-bold">Holidays</h1><CalendarLinks path="/family/holidays" /></div>
      {coming.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {coming.map((row) => <li key={row.id} className="px-5 py-3"><p className="text-lg font-semibold break-words">{row.name}</p><p>{holidayDays(row)}</p></li>)}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">The school has not entered any holidays yet.</p>}
    </main>
  )
}
