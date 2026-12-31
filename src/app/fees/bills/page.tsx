import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { isUuid } from '@/lib/admission-form'
import { today } from '@/lib/dates'
import { monthName, yearMonths, type Frequency } from '@/lib/fees'
import { createClient } from '@/lib/supabase/server'
import { getAccount, getYear } from '../data'
import { BillsForm } from './bills-form'

export const metadata: Metadata = { title: 'Make bills' }

export interface BillGroup { title: string; frequency: Frequency; starts: string; students: number; total: number }

/** Bills for everyone, or with ?student= for one person. */
export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { student, month: asked } = await searchParams
  if (student !== undefined && !isUuid(student as string)) notFound()
  const one = (student as string | undefined) ?? null
  const [year, account] = await Promise.all([getYear(), one ? getAccount(one) : null])
  if (one && !account) notFound()
  const months = year ? yearMonths(year.start_date, year.end_date) : []
  const now = today().slice(0, 7)
  const month = months.find((known) => known === asked) ?? months.find((known) => known === now) ?? (months[0] > now ? months[0] : months.at(-1))
  let groups: BillGroup[] = []
  if (month) {
    const { data, error } = await (await createClient()).rpc('preview_bills', { month: `${month}-01`, target_student: one })
    if (error) throw new Error(`Reading the bills to make failed: ${error.message}`)
    groups = data
  }
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={one ? `/fees/student/${one}` : '/fees'} className="text-primary underline underline-offset-4">{account?.full_name ?? 'Fees'}</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Make bills{account && ` for ${account.full_name}`}</h1>
      {!month ? <p>The super admin has to set the current school year under Classes first.</p> : (
        <>
          <p className="mb-6 max-w-2xl text-muted-foreground">
            {one ? 'For someone who joined late or wants to pay ahead.' : 'Do this once a month. Doing it again adds only what is missing, such as bills for new students.'}
          </p>
          <form className="mb-6 flex flex-wrap items-center gap-3">
            {one && <input type="hidden" name="student" value={one} />}
            <label htmlFor="month">Month</label>
            <Select key={month} id="month" name="month" defaultValue={month} className="w-56">
              {months.map((value) => <option key={value} value={value}>{monthName(value)}</option>)}
            </Select>
            <Button variant="outline">Show</Button>
          </form>
          <BillsForm key={`${month} ${one}`} month={month} student={one} groups={groups} />
        </>
      )}
    </main>
  )
}
