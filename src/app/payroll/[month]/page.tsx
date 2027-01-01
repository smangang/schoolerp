import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Tiles } from '@/components/charts'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, formatDateTime, today } from '@/lib/dates'
import { PAID_BY_LABEL } from '@/lib/expenses'
import { money, monthName } from '@/lib/fees'
import { KINDS, remarks, standing, STAFF_KIND_LABEL } from '@/lib/payroll'
import { getSession } from '@/lib/session'
import { getRun } from '../data'
import { MonthSteps, PayForm, UndoPayment } from '../run-forms'

export const metadata: Metadata = { title: 'Payroll' }

export default async function MonthPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params
  const [found, session] = await Promise.all([getRun(month), getSession()])
  if (!found) notFound()
  const { run, slips, before, payments } = found, name = monthName(month), now = today(), admin = session?.role === 'super_admin'
  const add = (pick: (slip: (typeof slips)[number]) => number, of = slips) => of.reduce((all, slip) => all + pick(slip), 0)
  const net = add(({ net }) => net), gross = add(({ gross }) => gross), unpaid = slips.filter(({ payment_id, net }) => !payment_id && net > 0)
  const earlier = [...before.values()], last = add(({ net }) => net, earlier), change = net - last
  const gone = earlier.filter(({ employee_id }) => !slips.some((slip) => slip.employee_id === employee_id))
  const pf = add(({ pf, pf_employer }) => pf + pf_employer), pt = add(({ pt }) => pt), paying = run.status === 'Approved' && unpaid.length > 0
  const link = 'text-primary underline underline-offset-4', files = `/payroll/${month}`
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/payroll" className={`${link} print:hidden`}>Payroll</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{name}</h1>
          <p className={run.status === 'Approved' && !unpaid.length ? 'font-semibold text-open' : 'font-semibold text-wait'}>{standing({ status: run.status, unpaid: unpaid.length, people: slips.length })}</p>
          <p className="text-muted-foreground">
            {run.submitted_at ? `Sent by ${run.submitter?.full_name ?? 'someone who left'}, ${formatDateTime(run.submitted_at)}` : `Begun by ${run.preparer?.full_name ?? 'someone who left'}, ${formatDateTime(run.prepared_at)}`}
            {run.approved_at && <><br />Approved by {run.approver?.full_name ?? 'someone who left'}, {formatDateTime(run.approved_at)}</>}
          </p>
        </div>
        {slips.length > 0 && (
          <div className="flex flex-wrap gap-3 print:hidden">
            <a href={`${files}/pdf`} target="_blank" className={buttonVariants({ variant: 'outline' })}>Register as PDF</a>
            <a href={`${files}/excel`} download className={buttonVariants({ variant: 'outline' })}>Save as Excel</a>
            {run.status === 'Approved' && <a href={`${files}/payslips`} target="_blank" className={buttonVariants({ variant: 'outline' })}>All payslips</a>}
            {paying && <a href={`${files}/bank`} download className={buttonVariants({ variant: 'outline' })}>List for the bank</a>}
          </div>
        )}
      </div>
      {run.reply && run.status === 'Draft' && <p className="mb-6 border-l-4 border-wait bg-card px-4 py-3"><strong>The super admin sent it back:</strong> <span className="break-words">{run.reply}</span></p>}
      <Tiles tiles={[
        { label: 'To be paid out', value: money(net), note: before.size ? (change ? `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than the month before` : 'The same as the month before') : `${slips.length} people` },
        { label: 'Earned', value: money(gross), note: `${KINDS.map((kind) => `${STAFF_KIND_LABEL[kind]} ${money(add(({ gross }) => gross, slips.filter(({ person }) => person.kind === kind)))}`).join(', ')}` },
        { label: 'PF to deposit', value: money(pf), note: 'Shares of the staff and of the school' },
        { label: 'Professional tax to deposit', value: money(pt) },
      ]} />
      {pf + pt > 0 && run.status === 'Approved' && <p className="mt-3 text-muted-foreground">The office enters PF and professional tax under Expenses when they are deposited. They are not part of the salaries.</p>}
      <div className="my-6"><MonthSteps month={month} name={name} status={run.status} net={net} people={slips.length} admin={admin} paid={slips.some(({ payment_id }) => payment_id)} negative={slips.some(({ net }) => net < 0)} /></div>
      {gone.length > 0 && <p className="mb-4 text-muted-foreground">On the payroll before and not now: {gone.map(({ person }) => person.name).join(', ')}</p>}
      {slips.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card" tabIndex={0} role="region" aria-label={`Salaries of ${name}`}>
          <table className="w-full">
            <thead><tr className="border-b text-left">{paying && <th scope="col" className="py-2 pl-4"><span className="sr-only">Paid now</span></th>}<th scope="col" className="px-4 py-2">Name</th><th scope="col" className="px-4 py-2 text-right">Days</th><th scope="col" className="px-4 py-2 text-right">Earned</th><th scope="col" className="px-4 py-2 text-right">Held back</th><th scope="col" className="px-4 py-2 text-right">To be paid</th><th scope="col" className="px-4 py-2">To note</th></tr></thead>
            <tbody>
              {slips.map((slip) => {
                const notes = remarks(slip, before.get(slip.employee_id)).filter((note) => before.size || note !== 'First payslip')
                return (
                  <tr key={slip.id} className="border-b align-top last:border-b-0">
                    {paying && <td className="py-2 pl-4">{!slip.payment_id && slip.net > 0 && <input type="checkbox" name="slip" value={slip.id} form="pay" defaultChecked aria-label={`${slip.person.name} was paid`} className="mt-1 size-5 accent-primary" />}</td>}
                    <td className="px-4 py-2"><Link href={`/payroll/${month}/${slip.id}`} className={`font-semibold ${link}`}>{slip.person.name}</Link><span className="block text-muted-foreground">{slip.person.job}</span></td>
                    <td className="px-4 py-2 text-right tabular-nums">{slip.days}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{money(slip.gross)}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{money(slip.gross - slip.net)}</td>
                    <td className={`px-4 py-2 text-right font-semibold whitespace-nowrap tabular-nums ${slip.net < 0 ? 'text-destructive' : ''}`}>{money(slip.net).replace('₹-', '−₹')}</td>
                    <td className="px-4 py-2">{notes.map((note) => <span key={note} className="block text-wait">{note}</span>)}{slip.payment_id ? <span className="text-open">Paid</span> : run.status === 'Approved' && !slip.person.account && <span className="text-wait">No bank account</span>}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot><tr className="border-t font-bold">{paying && <td />}<td className="px-4 py-2" colSpan={2}>Total of {slips.length}</td><td className="px-4 py-2 text-right whitespace-nowrap">{money(gross)}</td><td className="px-4 py-2 text-right whitespace-nowrap">{money(gross - net)}</td><td className="px-4 py-2 text-right whitespace-nowrap">{money(net)}</td><td /></tr></tfoot>
          </table>
        </div>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody has a salary for this month. Enter salaries in the <Link href="/staff" className={link}>staff records</Link>, then work it out again.</p>}
      {paying && <div className="mt-8"><PayForm month={month} now={now} first={run.month} /></div>}
      {payments.length > 0 && (
        <section aria-labelledby="payments" className="mt-10">
          <h2 id="payments" className="mb-3 text-xl font-bold">Payments</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {payments.map((payment) => (
              <li key={payment.id} className="space-y-1 px-5 py-3">
                <p className="flex flex-wrap justify-between gap-x-6"><span>{formatDate(payment.paid_on)}, {PAID_BY_LABEL[payment.method]}{payment.reference && ` ${payment.reference}`}<span className="text-muted-foreground">, entered by {payment.payer?.full_name ?? 'someone who left'}</span></span><strong>{payment.undone_at ? <s>{money(payment.total)}</s> : money(payment.total)}</strong></p>
                {payment.undone_at ? <p className="text-destructive">Undone: {payment.undo_reason}</p> : admin && <UndoPayment id={payment.id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
