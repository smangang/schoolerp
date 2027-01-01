import type { Metadata } from 'next'
import Link from 'next/link'
import { ROLES } from '@/app/admin/staff/roles'
import { ExcelLink } from '@/components/excel-link'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { money } from '@/lib/fees'
import { KINDS, staffNo, STAFF_KIND_LABEL } from '@/lib/payroll'
import { getSession } from '@/lib/session'
import { getStaff } from './data'

export const metadata: Metadata = { title: 'Staff records' }

export default async function StaffRecordsPage() {
  const [{ staff, accounts }, session] = await Promise.all([getStaff(), getSession()])
  const now = today(), here = staff.filter(({ left_on }) => !left_on || left_on >= now)
  const groups = [
    ...KINDS.map((kind) => ({ title: `${STAFF_KIND_LABEL[kind]} staff`, people: here.filter((row) => row.kind === kind) })),
    { title: 'No longer here', people: staff.filter(({ left_on }) => left_on && left_on < now) },
  ]
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <h1 className="text-3xl font-bold">Staff records</h1>
        <div className="flex flex-wrap gap-3">{staff.length > 0 && <ExcelLink href="/staff/excel" />}<Link href="/staff/new" className={buttonVariants()}>Add a staff record</Link></div>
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
      <div className="space-y-10">
        {groups.map(({ title, people }) => people.length > 0 && (
          <section key={title}>
            <h2 className="mb-3 text-xl font-bold">{title} <span className="font-normal text-muted-foreground">{people.length}</span></h2>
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
    </main>
  )
}
