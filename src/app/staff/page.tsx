import type { Metadata } from 'next'
import Link from 'next/link'
import { ROLES } from '@/app/admin/staff/roles'
import { ExcelLink } from '@/components/excel-link'
import { ListFilter } from '@/components/list-filter'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { money } from '@/lib/fees'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { staffNo } from '@/lib/payroll'
import { getSession } from '@/lib/session'
import { getStaff, pickStaff, readStaffFilters, staffGroup, STAFF_SHOW } from './data'

export const metadata: Metadata = { title: 'Staff records' }

const PAGE = 50

export default async function StaffRecordsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [{ staff, accounts }, session, query] = await Promise.all([getStaff(), getSession(), searchParams])
  const now = today(), filters = readStaffFilters(query), filtered = Boolean(filters.q || filters.show), found = pickStaff(staff, filters, now)
  const inGroup = (group: string) => found.filter((row) => staffGroup(row, now) === group)
  const { rows, page } = slicePage(Object.keys(STAFF_SHOW).flatMap(inGroup), readPage(query), PAGE)
  const groups = Object.entries(STAFF_SHOW).map(([group, title]) => ({ title, all: inGroup(group).length, people: rows.filter((row) => staffGroup(row, now) === group) }))
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <h1 className="text-3xl font-bold">Staff records</h1>
        <div className="flex flex-wrap gap-3">{staff.length > 0 && <ExcelLink href="/staff/excel" filters={filters} />}<Link href="/staff/new" className={buttonVariants()}>Add a staff record</Link></div>
      </div>
      {accounts.length > 0 && (
        <section aria-labelledby="accounts" className="mb-10 rounded-lg border-l-4 border-wait bg-card px-5 py-4">
          <h2 id="accounts" className="font-bold">Sign-in accounts without a staff record</h2>
          <p className="text-muted-foreground">They are not on the payroll until they have one.</p>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {accounts.map(({ id, name, role }) => <li key={id}>{id === session?.id && session.role !== 'super_admin' ? <span>{name} (you). The super admin adds your record.</span> : <Link href={`/staff/new?account=${id}`} className={link}>{name}, {ROLES[role].label}</Link>}</li>)}
          </ul>
        </section>
      )}
      {!staff.length && <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No staff records yet. Add everyone the school pays, with or without a sign-in account.</p>}
      {(filtered || staff.length > 10) && <ListFilter path="/staff" className="mb-8" search={{ value: filters.q, label: 'name, number, job or phone' }} choices={[{ name: 'show', label: 'Who to show', value: filters.show, options: [['', 'Everyone'], ...Object.entries(STAFF_SHOW)] }]} />}
      {staff.length > 0 && !found.length && <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody matches. Try another search.</p>}
      <div className="space-y-10">
        {groups.map(({ title, all, people }) => people.length > 0 && (
          <section key={title}>
            <h2 className="mb-3 text-xl font-bold">{title} <span className="font-normal text-muted-foreground">{all}</span></h2>
            <ul className="divide-y rounded-lg border bg-card">
              {people.map((row) => (
                <li key={row.id}>
                  <Link href={`/staff/${row.id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_12rem_10rem] sm:items-center">
                    <span className="min-w-0"><span className="block font-semibold break-words">{row.name}</span><span className="block text-muted-foreground">{staffNo(row.no)}, {row.job}</span></span>
                    <span className="text-muted-foreground">{row.left_on ? `Until ${formatDate(row.left_on)}` : `Since ${formatDate(row.joined_on)}`}</span>
                    <span className="sm:text-right">{row.salary === null ? <span className="text-wait">No salary yet</span> : money(row.salary)}{!row.bank && row.salary !== null && <span className="block text-sm text-wait">No bank account</span>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Pager page={page} size={PAGE} total={found.length} href={(to) => address('/staff', { ...filters, page: to })} />
    </main>
  )
}
