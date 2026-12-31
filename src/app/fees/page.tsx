import type { Metadata } from 'next'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { isUuid } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import { formatDate } from '@/lib/dates'
import { money } from '@/lib/fees'
import { searchFilter } from '@/lib/search'
import { createClient } from '@/lib/supabase/server'
import { ACCOUNT_COLUMNS, type Account } from './data'

export const metadata: Metadata = { title: 'Fees' }
const PAGE_SIZE = 50
const SHOW = { owing: 'Owing fees', overdue: 'Overdue', all: 'Everyone' }

export default async function FeesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '')
  const search = one('q').trim().slice(0, 100)
  const place = one('place')
  const show = one('show') in SHOW ? (one('show') as keyof typeof SHOW) : 'owing'
  const [classId, sectionId] = place.split('|')
  const page = Math.min(Math.max(1, Math.trunc(Number(one('page'))) || 1), 10_000)
  const supabase = await createClient()

  let query = supabase.from('fee_accounts').select(ACCOUNT_COLUMNS, { count: 'exact' })
    .order('sort_order').order('class_name').order('full_name').order('id')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  if (isUuid(classId)) query = query.eq('class_id', classId)
  if (isUuid(sectionId)) query = query.eq('section_id', sectionId)
  const filter = searchFilter(['full_name', 'admission_no', 'guardian_name', 'guardian_phone'], search)
  // A family at the counter is found whether or not they owe anything.
  if (filter) query = query.or(filter)
  else if (show === 'all') query = query.eq('status', 'Active')
  else query = query.gt(show === 'overdue' ? 'overdue' : 'balance', 0)
  const [classes, { data, count, error }, totals, refunds] = await Promise.all([
    getClassOptions(), query.returns<Account[]>(), supabase.rpc('fee_totals').single<{ balance: number; overdue: number; students: number }>(),
    supabase.from('online_payment_list').select('id', { count: 'exact', head: true }).gt('to_refund', 0),
  ])
  // Asking for a page past the end is an error to PostgREST and an empty list to people.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading fee accounts failed: ${error.message}`)
  if (totals.error) throw new Error(`Reading the fee totals failed: ${totals.error.message}`)
  const rows = data ?? []
  const pages = Math.ceil((count ?? 0) / PAGE_SIZE)
  const pageLink = (to: number) => `/fees?${new URLSearchParams({ q: search, place, show, page: String(to) })}`

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-5">
        <h1 className="text-3xl font-bold">Fees</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/fees/structure" className={buttonVariants({ variant: 'outline' })}>Fee amounts</Link>
          <Link href="/fees/bills" className={buttonVariants({ variant: 'outline' })}>Make bills</Link>
          <Link href="/fees/collection" className={buttonVariants({ variant: 'outline' })}>Collection</Link>
          <Link href="/fees/reminders" className={buttonVariants({ variant: 'outline' })}>Reminders</Link>
          <Link href="/fees/online" className={buttonVariants({ variant: 'outline' })}>Online payments</Link>
          <Link href="/fees/expenses" className={buttonVariants({ variant: 'outline' })}>Expenses</Link>
        </div>
      </div>
      <p className="mb-6">
        {totals.data.students
          ? <><strong>{money(totals.data.balance)}</strong> owed by {totals.data.students === 1 ? '1 student' : `${totals.data.students} students`}{totals.data.overdue > 0 && <>, of which <strong>{money(totals.data.overdue)}</strong> is overdue</>}.</>
          : 'Nobody owes anything.'}
      </p>
      {Boolean(refunds.count) && <p className="mb-6 border-l-4 border-wait bg-card px-4 py-3">{refunds.count === 1 ? 'One online payment has' : `${refunds.count} online payments have`} money to give back. <Link href="/fees/online" className="font-semibold text-primary underline underline-offset-4">Open Online payments</Link></p>}
      <form role="search" className="mb-6 grid gap-3 sm:grid-cols-[1fr_12rem_11rem_auto]">
        <Input name="q" type="search" defaultValue={search} autoFocus aria-label="Search by name, admission number or phone" placeholder="Name, admission number or phone" maxLength={100} />
        <Select name="place" aria-label="Class" defaultValue={place}>
          <option value="">All classes</option>
          {classes.map((option) => (
            <optgroup key={option.id} label={option.name}>
              <option value={option.id}>All of {option.name}</option>
              {option.sections.map((section) => <option key={section.id} value={`${option.id}|${section.id}`}>{option.name} {section.section_name}</option>)}
            </optgroup>
          ))}
        </Select>
        <Select name="show" aria-label="Who to show" defaultValue={show}>
          {Object.entries(SHOW).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Button>Find</Button>
      </form>

      {rows.length ? (
        <>
          <p className="mb-2 text-muted-foreground">{count === 1 ? '1 student' : `${count} students`}{search && ', whether or not they owe anything'}</p>
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/fees/student/${row.id}`} className="grid grid-cols-[1fr_auto] gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_1fr_11rem] sm:items-center">
                  <span className="min-w-0"><span className="block font-semibold break-words">{row.full_name}</span><span className="text-muted-foreground">{row.class_name}, {row.admission_no}{row.status !== 'Active' && ', left'}</span></span>
                  <span className="hidden min-w-0 sm:block"><span className="block break-words">{row.guardian_name}</span><span className="tabular-nums">{row.guardian_phone}</span></span>
                  <span className="text-right">
                    <span className="block font-semibold">{row.balance ? money(row.balance) : 'Nothing owed'}</span>
                    {row.overdue > 0 && <span className="text-destructive">{row.overdue < row.balance && `${money(row.overdue)} `}overdue since {formatDate(row.overdue_since!)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {search || place || page > 1 ? 'Nobody matches. Try another class or search.' : 'Set the fee amounts for each class, then make the bills for a month. Students who owe fees are listed here.'}
        </p>
      )}
      {(pages > 1 || page > 1) && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
          {page > 1 ? <Link href={pageLink(page - 1)} className="text-primary underline underline-offset-4">Previous</Link> : <span />}
          <span>Page {page} of {Math.max(pages, 1)}</span>
          {page < pages ? <Link href={pageLink(page + 1)} className="text-primary underline underline-offset-4">Next</Link> : <span />}
        </nav>
      )}
    </main>
  )
}
