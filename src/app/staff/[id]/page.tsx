import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ROLES } from '@/app/admin/staff/roles'
import { Pager } from '@/components/pager'
import { isUuid } from '@/lib/admission-form'
import { formatDate, today } from '@/lib/dates'
import { money, monthName } from '@/lib/fees'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { salaryTotal, staffNo, STAFF_KIND_LABEL, type PayLine, type Payslip } from '@/lib/payroll'
import { getSession } from '@/lib/session'
import type { StaffRole } from '@/lib/staff-roles'
import { createClient } from '@/lib/supabase/server'
import { getEmployee, getStaff, type Advance, type Salary } from '../data'
import { RecordForm } from '../record-form'
import { AdvanceForm, ChangeAdvance, DeleteRecord, RemoveSalary, SalaryForm } from './pay-forms'

export const metadata: Metadata = { title: 'Staff record' }

const PAGE = 12
const words = (lines: PayLine[]) => lines.map(({ name, amount }) => `${name} ${money(amount)}`).join(', ')

export default async function RecordPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params
  const person = isUuid(id) ? await getEmployee(id) : null
  if (!person) notFound()
  const supabase = await createClient(), now = today()
  const [session, { accounts }, salaries, advances, slips, runs, account] = await Promise.all([
    getSession(), getStaff(),
    supabase.from('staff_salaries').select('starts, basic, da, allowances, deductions, set_at').eq('employee_id', id).order('starts', { ascending: false }).returns<Salary[]>(),
    supabase.rpc('advance_list', { employee: id }),
    supabase.from('payslips').select('id, month, net, days, payment_id').eq('employee_id', id).order('month', { ascending: false }).returns<Pick<Payslip, 'id' | 'month' | 'net' | 'days' | 'payment_id'>[]>(),
    supabase.from('payroll_runs').select('month').eq('status', 'Approved').order('month', { ascending: false }).limit(1).returns<{ month: string }[]>(),
    person.profile_id ? supabase.from('profiles').select('id, full_name, role, phone').eq('id', person.profile_id).maybeSingle<{ id: string; full_name: string; role: StaffRole; phone: string | null }>() : null,
  ])
  const error = salaries.error ?? advances.error ?? slips.error ?? runs.error ?? account?.error
  if (error) throw new Error(`Reading a staff record failed: ${error.message}`)
  const paid = slicePage(slips.data!, readPage(await searchParams), PAGE)
  const own = session?.role !== 'super_admin' && person.profile_id === session?.id
  const choices = [...(account?.data ? [{ id: account.data.id, name: account.data.full_name, role: account.data.role, phone: account.data.phone }] : []), ...accounts].filter((one) => session?.role === 'super_admin' || one.id !== session?.id)
    .map(({ id, name, role, phone }) => ({ id, name, label: ROLES[role]?.label ?? 'Staff', phone, teaching: role === 'teacher' }))
  const approved = runs.data![0]?.month ?? '', month = `${now.slice(0, 7)}-01`
  const current = salaries.data!.find(({ starts }) => starts <= month)
  // A first salary counts from the month of joining, and a rise from the first month that is still open.
  const open = approved >= month ? new Date(Date.UTC(Number(approved.slice(0, 4)), Number(approved.slice(5, 7)), 1)).toISOString().slice(0, 7) : month.slice(0, 7)
  const first = person.joined_on > approved && person.joined_on.slice(0, 7) > '2000' ? person.joined_on.slice(0, 7) : open
  const link = 'text-primary underline underline-offset-4'
  return (
    <main className="mx-auto max-w-3xl space-y-12 px-4 pt-8 pb-16 sm:px-6">
      <div>
        <Link href="/staff" className={link}>Staff records</Link>
        <h1 className="mt-3 text-3xl font-bold break-words">{person.full_name}</h1>
        <p className="text-muted-foreground">{staffNo(person.employee_no)}, {person.job_title}, {STAFF_KIND_LABEL[person.kind].toLowerCase()}. {person.left_on ? `Until ${formatDate(person.left_on)}` : `Since ${formatDate(person.joined_on)}`}</p>
        {own && <p className="mt-4 border-l-4 border-wait bg-card px-4 py-3">This is your own record. Only the super admin changes it.</p>}
      </div>

      <section aria-labelledby="salary" className="space-y-4">
        <h2 id="salary" className="text-xl font-bold">Salary</h2>
        {salaries.data!.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {salaries.data!.map((row) => (
              <li key={row.starts} className="px-5 py-3">
                <p className="flex flex-wrap justify-between gap-x-6"><span className="font-semibold">From {monthName(row.starts.slice(0, 7))}{row === current && <span className="font-normal text-open">, counts now</span>}</span><strong>{money(salaryTotal(row))} a month</strong></p>
                <p className="text-muted-foreground">{words([{ name: 'Basic', amount: row.basic }, ...(row.da ? [{ name: 'Dearness allowance', amount: row.da }] : []), ...row.allowances])}{row.deductions.length > 0 && <>. Held back: {words(row.deductions)}</>}</p>
                {!own && row.starts > approved && <RemoveSalary employee={id} starts={row.starts} name={monthName(row.starts.slice(0, 7))} />}
              </li>
            ))}
          </ul>
        ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No salary yet. Without one the person is not on the payroll.</p>}
        {!own && (salaries.data!.length ? <details><summary className={`cursor-pointer ${link}`}>Change the salary</summary><div className="mt-4"><SalaryForm key={current?.set_at} employee={id} current={current ?? salaries.data![0]} month={open} /></div></details> : <SalaryForm employee={id} month={first} />)}
      </section>

      <section aria-labelledby="advances" className="space-y-4">
        <h2 id="advances" className="text-xl font-bold">Advances and loans</h2>
        <p className="text-muted-foreground">The portal holds them back month by month until they are given back. The office enters the money that was handed out under Expenses.</p>
        {(advances.data as Advance[]).length > 0 && (
          <ul className="divide-y rounded-lg border bg-card">
            {(advances.data as Advance[]).map((row) => (
              <li key={row.id} className="px-5 py-3">
                <p className="flex flex-wrap justify-between gap-x-6"><span className="font-semibold">{money(row.amount)} on {formatDate(row.given_on)}</span><span className={row.left && !row.closed ? 'font-semibold text-wait' : 'text-muted-foreground'}>{row.closed ? `Ended with ${money(row.left)} left` : row.left ? `${money(row.left)} left` : 'Given back'}</span></p>
                {row.note && <p className="break-words text-muted-foreground">{row.note}</p>}
                {!own && !row.closed && row.left > 0 && <ChangeAdvance key={row.monthly} advance={row} />}
              </li>
            ))}
          </ul>
        )}
        {!own && <details><summary className={`cursor-pointer ${link}`}>Note a new advance</summary><div className="mt-4"><AdvanceForm employee={id} now={now} /></div></details>}
      </section>

      {slips.data!.length > 0 && (
        <section aria-labelledby="slips">
          <h2 id="slips" className="mb-3 text-xl font-bold">Payslips</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {paid.rows.map((slip) => (
              <li key={slip.id} className="flex flex-wrap justify-between gap-x-6 px-5 py-2.5"><Link href={`/payroll/${slip.month.slice(0, 7)}/${slip.id}`} className={link}>{monthName(slip.month.slice(0, 7))}</Link><span>{money(slip.net)}{slip.payment_id ? <span className="text-open">, paid</span> : <span className="text-muted-foreground">, not paid</span>}</span></li>
            ))}
          </ul>
          <Pager page={paid.page} size={PAGE} total={slips.data!.length} href={(to) => `${address(`/staff/${id}`, { page: to })}#slips`} />
        </section>
      )}

      {!own && (
        <section aria-labelledby="record">
          <h2 id="record" className="mb-4 text-xl font-bold">Record</h2>
          <RecordForm accounts={choices} now={now} saved={person} />
          {!slips.data!.length && !(advances.data as Advance[]).length && <div className="mt-8"><DeleteRecord employee={id} name={person.full_name} /></div>}
        </section>
      )}
    </main>
  )
}
