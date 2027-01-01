import type { Metadata } from 'next'
import { SLIP } from '@/app/payroll/data'
import { PayslipLines } from '@/components/payslip-lines'
import { buttonVariants } from '@/components/ui/button'
import { money, monthName } from '@/lib/fees'
import type { Payslip } from '@/lib/payroll'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Your payslips' }

export default async function MyPayslipsPage() {
  const { data, error } = await (await createClient()).rpc('my_payslips').select(SLIP).order('month', { ascending: false }).limit(60).returns<Payslip[]>()
  if (error) throw new Error(`Reading your payslips failed: ${error.message}`)
  const slips = data as Payslip[]
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Your payslips</h1>
      <p className="mb-6 text-muted-foreground">Ask HR or the super admin if something is not right.</p>
      {slips.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {slips.map((slip, i) => (
            <li key={slip.id}>
              <details open={!i}>
                <summary className="flex cursor-pointer flex-wrap justify-between gap-x-6 px-5 py-3"><span className="font-semibold">{monthName(slip.month.slice(0, 7))}</span><span>{money(slip.net)}<span className={slip.payment_id ? 'text-open' : 'text-wait'}>{slip.payment_id ? ', paid' : ', not paid yet'}</span></span></summary>
                <div className="space-y-4 px-5 pb-5"><PayslipLines slip={slip} />{slip.note && <p className="break-words">{slip.note}</p>}<a href={`/payslips/${slip.id}`} target="_blank" className={buttonVariants({ variant: 'outline' })}>Payslip as PDF</a></div>
              </details>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No payslips yet. They appear here when a month is approved.</p>}
    </main>
  )
}
