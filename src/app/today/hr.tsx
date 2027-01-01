import Link from 'next/link'
import { getMonths } from '@/app/payroll/data'
import { getStaff } from '@/app/staff/data'
import { ChartCard, ChartGrid, Tiles } from '@/components/charts'
import { formatDate } from '@/lib/dates'
import { money, monthName } from '@/lib/fees'
import { KIND_LABEL, type LeaveKind } from '@/lib/leave'
import { costChart, KINDS, nextMonths, standing, STAFF_KIND_LABEL } from '@/lib/payroll'
import { createClient } from '@/lib/supabase/server'
import { count } from '@/lib/today'
import { ComingDays, getComing, LINK, Page, Part, Waiting, type Task } from './parts'

interface Away { id: string; kind: LeaveKind; ends: string; staff: { full_name: string } }

/** What HR has to do next, and who works at the school. */
export async function HrDashboard({ now }: { now: string }) {
  const supabase = await createClient()
  const [{ staff, accounts }, months, away, asked, coming] = await Promise.all([
    getStaff(), getMonths(),
    supabase.from('staff_leave').select('id, kind, ends, staff:profiles!staff_leave_staff_id_fkey(full_name)').eq('status', 'Approved').lte('starts', now).gte('ends', now).order('ends').returns<Away[]>(),
    supabase.from('staff_leave').select('id', { count: 'exact', head: true }).eq('status', 'Pending'), getComing(now),
  ])
  const error = away.error ?? asked.error
  if (error) throw new Error(`Reading the dashboard failed: ${error.message}`)
  const here = staff.filter(({ left_on }) => !left_on || left_on >= now), last = months[0], month = last?.month.slice(0, 7)
  const waiting: Task[] = []
  const next = nextMonths(months, now).filter((one) => one < now.slice(0, 7) || Number(now.slice(8)) >= 24)[0]
  if (last?.status === 'Draft') waiting.push({ text: last.reply ? `Payroll of ${monthName(month)} was sent back: ${last.reply}` : `Payroll of ${monthName(month)} is in preparation`, href: `/payroll/${month}`, link: 'Go on' })
  if (last?.status === 'Approved' && last.unpaid) waiting.push({ text: `${count(last.unpaid, 'salary', 'salaries')} of ${monthName(month)} to pay`, href: `/payroll/${month}`, link: 'Open the month' })
  if (next && here.length) waiting.push({ text: `Payroll of ${monthName(next)} is not prepared`, href: '/payroll', link: 'Open Payroll' })
  const salary = here.filter((row) => row.salary === null).length, bank = here.filter((row) => row.salary !== null && !row.bank).length
  if (accounts.length) waiting.push({ text: `${count(accounts.length, 'sign-in account')} without a staff record`, href: '/staff', link: 'Open Staff records' })
  if (salary) waiting.push({ text: `${count(salary, 'staff record')} without a salary`, href: '/payroll', link: 'See who' })
  if (bank) waiting.push({ text: `${count(bank, 'staff record')} without a bank account`, href: '/staff', link: 'Open Staff records' })
  return (
    <Page now={now}>
      <Tiles tiles={[
        { label: 'Staff', value: String(here.length), note: KINDS.map((kind) => `${here.filter((row) => row.kind === kind).length} ${STAFF_KIND_LABEL[kind].toLowerCase()}`).join(', '), href: '/staff' },
        { label: 'On leave today', value: String(away.data!.length), note: asked.count ? `${count(asked.count, 'request')} with the super admin` : 'No requests waiting', href: '/staff/leave' },
        { label: 'Salaries a month', value: money(here.reduce((all, row) => all + (row.salary ?? 0), 0)), note: 'Before anything is held back', href: '/staff' },
        { label: last ? `Payroll of ${monthName(month)}` : 'Payroll', value: last ? money(last.net) : '–', note: last ? standing(last) : 'No month yet', href: last ? `/payroll/${month}` : '/payroll' },
      ]} />
      <Waiting tasks={waiting} />
      <Part id="charts" title="Staff and salaries">
        <ChartGrid>
          <ChartCard chart={costChart(months)} href="/payroll" more="Payroll" none="Approved months appear here." />
          <ChartCard chart={{ kind: 'donut', title: 'Teaching and non-teaching', unit: 'number', parts: KINDS.map((kind) => ({ name: STAFF_KIND_LABEL[kind], tone: kind === 'Teaching' ? 1 : 2, value: here.filter((row) => row.kind === kind).length })) }} none="No staff records yet." />
        </ChartGrid>
      </Part>
      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-2">
        <Part id="away" title="Staff on leave">
          {away.data!.length ? <ul className="divide-y border-y">{away.data!.map(({ id, kind, ends, staff }) => <li key={id} className="py-2"><span className="font-semibold break-words">{staff.full_name}</span><span className="block text-muted-foreground">{KIND_LABEL[kind]}, {ends === now ? 'today' : `until ${formatDate(ends)}`}</span></li>)}</ul> : <p>Nobody is on leave today.</p>}
          <p className="mt-3"><Link href="/staff/leave" className={LINK}>Open Staff leave</Link></p>
        </Part>
        <ComingDays coming={coming} now={now} />
      </div>
    </Page>
  )
}
