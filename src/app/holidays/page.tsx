import type { Metadata } from 'next'
import { Pager } from '@/components/pager'
import { today } from '@/lib/dates'
import { getHolidays } from '@/lib/holiday-data'
import { comingHolidays, holidayDays, type Holiday } from '@/lib/holidays'
import { one, readPage, slicePage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { CalendarLinks } from './calendar'
import { HolidayForm } from './holiday-form'

export const metadata: Metadata = { title: 'Holidays' }

const PAGE = 20

export default async function HolidaysPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [all, session, query] = await Promise.all([getHolidays(), getSession(), searchParams])
  const now = today(), admin = session?.role === 'super_admin'
  const coming = comingHolidays(all, now), earlier = all.filter(({ ends }) => ends < now)
  const { rows, page } = slicePage(earlier, readPage(query), PAGE)
  const list = (rows: Holiday[]) => (
    <ul className="divide-y rounded-lg border bg-card">
      {rows.map((row) => (
        <li key={row.id} className="px-5 py-4">
          <p className="text-lg font-semibold break-words">{row.name}</p>
          <p>{holidayDays(row)}{!row.staff_off && <span className="text-muted-foreground">, students only</span>}</p>
          {admin && (
            <details className="mt-1">
              <summary aria-label={`Change ${row.name}`} className="w-fit cursor-pointer text-primary underline underline-offset-4">Change</summary>
              <div className="mt-4"><HolidayForm key={JSON.stringify(row)} saved={row} /></div>
            </details>
          )}
        </li>
      ))}
    </ul>
  )
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-bold">Holidays</h1><CalendarLinks path="/holidays/pdf" /></div>
      {admin && (
        <section aria-labelledby="add" className="mb-10 rounded-lg border bg-card p-5">
          <h2 id="add" className="text-xl font-bold">Add a holiday</h2>
          <p className="mb-4 text-muted-foreground">Nobody is asked for attendance on these days, and they do not count as leave. Sundays need no entry.</p>
          <HolidayForm />
        </section>
      )}
      <section aria-labelledby="coming">
        <h2 id="coming" className="mb-3 text-xl font-bold">Coming</h2>
        {coming.length ? list(coming) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{admin ? 'No holidays entered. Add the school’s list for the year above.' : 'No holidays entered yet.'}</p>}
      </section>
      {earlier.length > 0 && (
        <details id="earlier" open={Boolean(one(query, 'page'))} className="mt-10">
          <summary className="mb-3 w-fit cursor-pointer text-xl font-bold">Earlier</summary>
          {list(rows)}
          <Pager page={page} size={PAGE} total={earlier.length} href={(to) => `/holidays?page=${to}#earlier`} />
        </details>
      )}
    </main>
  )
}
