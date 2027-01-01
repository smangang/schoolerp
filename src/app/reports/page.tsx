import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { BOARD, daysText, REPORT_KEYS, REPORTS } from '@/lib/reports'
import { getDays } from './data'
import { Period } from './period'

export const metadata: Metadata = { title: 'Reports' }

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const { from, to, problem, year } = await getDays((key) => params[key])
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Reports</h1>
      <p className="mb-6 text-muted-foreground">For meetings and for the board. Choose the days, tick what you need, and save it all as one file.</p>
      <Period path="/reports" days={{ from, to }} year={year} problem={problem} />
      {!problem && (
        <form action="/reports/pdf">
          <input type="hidden" name="from" value={from} /><input type="hidden" name="to" value={to} />
          <fieldset>
            <legend className="mb-3 text-xl font-bold">{daysText({ from, to })}</legend>
            <ul className="divide-y rounded-lg border bg-card">
              {REPORT_KEYS.map((key) => {
                const { title, about } = REPORTS[key]
                return (
                  <li key={key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
                    <label className="flex min-w-0 flex-1 basis-72 cursor-pointer items-start gap-3">
                      <input type="checkbox" name="r" value={key} defaultChecked={BOARD.includes(key)} className="mt-1 size-5 shrink-0 accent-primary" />
                      <span><strong className="block">{title}</strong><span className="text-muted-foreground">{about}</span>{'names' in REPORTS[key] && <span className="block font-semibold text-wait">Names students. Keep it inside the school.</span>}</span>
                    </label>
                    <Link href={`/reports/${key}?from=${from}&to=${to}`} aria-label={`Look at ${title}`} className="text-primary underline underline-offset-4">Look at it</Link>
                  </li>
                )
              })}
            </ul>
          </fieldset>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button>Save as PDF</Button>
            <Button variant="outline" formAction="/reports/excel">Save as Excel</Button>
          </div>
          <p className="mt-3 text-muted-foreground">The PDF has the charts and is ready to print or send. The Excel file has every table on a sheet of its own. All but the last report hold totals only, without names.</p>
        </form>
      )}
    </main>
  )
}
