import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PayslipLines } from '@/components/payslip-lines'
import { buttonVariants } from '@/components/ui/button'
import { monthName } from '@/lib/fees'
import { staffNo } from '@/lib/payroll'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getRun } from '../../data'
import { SlipForm } from '../../run-forms'

export const metadata: Metadata = { title: 'Payslip' }

export default async function SlipPage({ params }: { params: Promise<{ month: string; slip: string }> }) {
  const { month, slip: id } = await params
  const [found, session] = await Promise.all([getRun(month), getSession()])
  const at = found?.slips.findIndex((one) => one.id === id) ?? -1
  if (!found || at < 0) notFound()
  const { run, slips } = found, slip = slips[at], link = 'text-primary underline underline-offset-4'
  const { data: mine } = session?.role === 'super_admin' ? { data: null } : await (await createClient()).from('employees').select('id').eq('profile_id', session!.id).maybeSingle<{ id: string }>()
  const own = mine?.id === slip.employee_id
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/payroll/${month}`} className={link}>{monthName(month)}</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-bold break-words">{slip.person.name}</h1><p className="text-muted-foreground">{staffNo(slip.person.no)}, {slip.person.job}. <Link href={`/staff/${slip.employee_id}`} className={link}>Staff record</Link></p></div>
        {run.status === 'Approved' && <a href={`/payslips/${slip.id}`} target="_blank" className={buttonVariants({ variant: 'outline' })}>Payslip as PDF</a>}
      </div>
      <div className="grid items-start gap-8 md:grid-cols-2">
        <div>
          <PayslipLines slip={slip} />
          {slip.note && <p className="mt-3 break-words">{slip.note}</p>}
        </div>
        {run.status !== 'Draft' ? <p className="text-muted-foreground">{run.status === 'Approved' ? 'This month is approved and can no longer be changed.' : 'This month waits for approval. Take it back to change it.'}</p>
          : own ? <p className="border-l-4 border-wait bg-card px-4 py-3">This is your own payslip. Only the super admin changes it.</p> : <SlipForm key={JSON.stringify([slip.unpaid_days, slip.extras, slip.cuts, slip.note])} slip={slip} />}
      </div>
      <nav aria-label="People" className="mt-10 flex justify-between gap-6">
        {slips[at - 1] ? <Link href={`/payroll/${month}/${slips[at - 1].id}`} className={link}>{slips[at - 1].person.name}</Link> : <span />}
        {slips[at + 1] && <Link href={`/payroll/${month}/${slips[at + 1].id}`} className={`text-right ${link}`}>Next: {slips[at + 1].person.name}</Link>}
      </nav>
    </main>
  )
}
