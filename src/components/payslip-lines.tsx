import { money } from '@/lib/fees'
import type { Payslip } from '@/lib/payroll'

/** What was earned, what was held back and what is paid. */
export function PayslipLines({ slip }: { slip: Payslip }) {
  const held = slip.gross - slip.net
  return (
    <dl className="divide-y rounded-lg border bg-card">
      <div className="flex justify-between gap-4 px-4 py-3 text-xl font-bold"><dt>To be paid</dt><dd>{money(slip.net).replace('₹-', '−₹')}</dd></div>
      <div className="flex justify-between gap-4 px-4 py-2 text-muted-foreground"><dt>Days paid</dt><dd>{slip.days} of 30</dd></div>
      {slip.earnings.map(({ name, full, amount }, i) => <div key={i} className="flex justify-between gap-4 px-4 py-2"><dt className="min-w-0 break-words">{name}{full !== undefined && full !== amount && <span className="text-muted-foreground"> of {money(full)}</span>}</dt><dd>{money(amount)}</dd></div>)}
      <div className="flex justify-between gap-4 px-4 py-2 font-semibold"><dt>Earned</dt><dd>{money(slip.gross)}</dd></div>
      {slip.deductions.map(({ name, amount }, i) => <div key={i} className="flex justify-between gap-4 px-4 py-2"><dt className="min-w-0 break-words">{name}</dt><dd>−{money(amount)}</dd></div>)}
      <div className="flex justify-between gap-4 px-4 py-2 font-semibold"><dt>Held back</dt><dd>{held ? `−${money(held)}` : money(0)}</dd></div>
      {slip.pf_employer > 0 && <div className="flex justify-between gap-4 px-4 py-2 text-muted-foreground"><dt>The school adds to Provident Fund</dt><dd>{money(slip.pf_employer)}</dd></div>}
    </dl>
  )
}
