import type { Metadata } from 'next'
import Link from 'next/link'
import { getStaff } from '@/app/staff/data'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { today } from '@/lib/dates'
import { money, monthName } from '@/lib/fees'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { nextMonths, standing } from '@/lib/payroll'
import { getMonths, getSettings } from './data'
import { StartMonth } from './run-forms'

export const metadata: Metadata = { title: 'Payroll' }

const PAGE = 12

export default async function PayrollPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [months, { staff }, settings, query] = await Promise.all([getMonths(), getStaff(), getSettings(), searchParams])
  const { rows, page } = slicePage(months, readPage(query), PAGE)
  const now = today(), without = staff.filter(({ salary, left_on }) => salary === null && (!left_on || left_on >= now)), next = nextMonths(months, now)
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-bold">Payroll</h1><p className="text-muted-foreground">HR prepares a month, the super admin approves it, and then salaries are paid.</p></div>
        <Link href="/payroll/settings" className={buttonVariants({ variant: 'outline' })}>PF and professional tax</Link>
      </div>
      <div className="mb-8 space-y-3">
        {!staff.length && <p className="border-l-4 border-wait bg-card px-4 py-3">Add <Link href="/staff" className={link}>staff records</Link> with salaries first.</p>}
        {without.length > 0 && <p className="border-l-4 border-wait bg-card px-4 py-3">Without a salary and so not on the payroll: {without.map(({ id, name }, i) => <span key={id}>{i > 0 && ', '}<Link href={`/staff/${id}`} className={link}>{name}</Link></span>)}</p>}
        {!settings.pt_slabs.length && staff.length > 0 && <p className="border-l-4 border-wait bg-card px-4 py-3">No professional tax is held back until its slabs are filled in under <Link href="/payroll/settings" className={link}>PF and professional tax</Link>.</p>}
      </div>
      {staff.length > 0 && (next.length > 0 ? <StartMonth months={next.map((value) => ({ value, name: monthName(value) }))} /> : months[0]?.status !== 'Approved' ? <p className="text-muted-foreground">Finish {monthName(months[0].month.slice(0, 7))} before the next month.</p> : <p className="text-muted-foreground">The next month can be prepared when it has begun.</p>)}
      {months.length > 0 && (
        <ul className="mt-8 divide-y rounded-lg border bg-card">
          {rows.map((run) => (
            <li key={run.month}>
              <Link href={`/payroll/${run.month.slice(0, 7)}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_8rem_10rem_16rem] sm:items-center">
                <span className="font-semibold">{monthName(run.month.slice(0, 7))}</span>
                <span className="text-muted-foreground">{run.people} {run.people === 1 ? 'person' : 'people'}</span>
                <span className="sm:text-right">{money(run.net)}</span>
                <span className={`sm:text-right ${run.status === 'Approved' && !run.unpaid ? 'text-open' : 'text-wait'}`}>{standing(run)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} size={PAGE} total={months.length} href={(to) => address('/payroll', { page: to })} />
    </main>
  )
}
