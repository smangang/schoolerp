'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { PayLines } from '@/components/pay-lines'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PAID_BY, PAID_BY_LABEL } from '@/lib/expenses'
import { DEDUCTIONS, EXTRAS, type Payslip, type PayrollStatus } from '@/lib/payroll'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { approveMonth, changeSlip, deleteMonth, paySalaries, reopenMonth, startMonth, submitMonth, undoPayment, workOutAgain } from './actions'

export function StartMonth({ months }: { months: { value: string; name: string }[] }) {
  const { message, pending, run } = useAction()
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault()
      const month = String(new FormData(event.currentTarget).get('month'))
      run(() => startMonth(month))
    }}>
      <label className="grid gap-1 font-semibold">Month<Select name="month" className="w-52 font-normal">{months.map(({ value, name }) => <option key={value} value={value}>{name}</option>)}</Select></label>
      <Button disabled={pending}>{pending ? 'Working it out…' : 'Prepare salaries'}</Button>
      <div className="w-full"><Message message={message} /></div>
    </form>
  )
}

/** What can be done with the month now. `net` is what the person has seen, so nobody sends or approves other figures. */
export function MonthSteps({ month, name, status, net, people, admin, paid, negative }: { month: string; name: string; status: PayrollStatus; net: number; people: number; admin: boolean; paid: boolean; negative: boolean }) {
  const { message, pending, run } = useAction()
  const [answer, setAnswer] = useState('')
  return (
    <div className="space-y-4 print:hidden">
      {status === 'Submitted' && admin && <Field id="answer" label="Message to HR when you send it back" optional><Input id="answer" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={500} /></Field>}
      <div className="flex flex-wrap gap-3">
        {status === 'Draft' && <>
          <Button disabled={pending || !people || negative} onClick={() => run(() => submitMonth(month, net))}>Send for approval</Button>
          <Button variant="outline" disabled={pending} onClick={() => run(() => workOutAgain(month))}>Work out again</Button>
          <Button variant="ghost" disabled={pending} onClick={() => { if (window.confirm(`Delete the draft of ${name}? What was entered for this month is lost.`)) run(() => deleteMonth(month)) }}>Delete draft</Button>
        </>}
        {status === 'Submitted' && admin && <Button disabled={pending} onClick={() => run(() => approveMonth(month, net))}>Approve</Button>}
        {status === 'Submitted' && <Button variant="outline" disabled={pending} onClick={() => run(() => reopenMonth(month, answer))}>{admin ? 'Send back' : 'Take back to change it'}</Button>}
        {status === 'Approved' && admin && !paid && <Button variant="outline" disabled={pending} onClick={() => { if (window.confirm(`Open ${name} again? Staff no longer see their payslips until it is approved again.`)) run(() => reopenMonth(month, '')) }}>Open again</Button>}
      </div>
      <Message message={message} />
    </div>
  )
}

/** The people are ticked in the table, whose boxes name this form. */
export function PayForm({ month, now, first }: { month: string; now: string; first: string }) {
  const { message, pending, run } = useAction()
  const [id, setId] = useState(randomId)
  return (
    <form id="pay" className="space-y-5 rounded-lg border bg-card p-5 print:hidden" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => paySalaries(month, id, data), () => setId(randomId()))
    }}>
      <div><h2 className="text-xl font-bold">Mark as paid</h2><p className="text-muted-foreground">Pay the people first, then tick them in the table and save it here. The total is entered as one expense without names.</p></div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="paid_on" label="Paid on"><Input id="paid_on" name="paid_on" type="date" min={first} max={now} defaultValue={now} required /></Field>
        <Field id="method" label="How"><Select id="method" name="method" defaultValue="BankTransfer">{PAID_BY.map((way) => <option key={way} value={way}>{PAID_BY_LABEL[way]}</option>)}</Select></Field>
        <Field id="reference" label="Reference" optional><Input id="reference" name="reference" maxLength={60} autoComplete="off" /></Field>
      </div>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Mark as paid'}</Button>
    </form>
  )
}

export function UndoPayment({ id }: { id: string }) {
  const { message, pending, run } = useAction()
  const [reason, setReason] = useState('')
  return (
    <details className="print:hidden">
      <summary className="cursor-pointer text-destructive underline underline-offset-4">Undo this payment</summary>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 gap-1">Reason<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} /></label>
        <Button variant="destructive" disabled={pending} onClick={() => run(() => undoPayment(id, reason))}>Undo</Button>
      </div>
      <Message message={message} />
    </details>
  )
}

export function SlipForm({ slip }: { slip: Payslip }) {
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-6 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => changeSlip(slip.id, data))
    }}>
      <Field id="unpaid" label="Unpaid days" optional hint={`Empty means the approved leave without pay in the portal, which is ${slip.leave_days} ${slip.leave_days === 1 ? 'day' : 'days'}. Each day takes off a thirtieth of the salary.`}>
        <Input id="unpaid" name="unpaid" type="number" min={0} max={31} step={0.5} defaultValue={slip.unpaid_days ?? ''} aria-describedby="unpaid-hint" className="w-28" />
      </Field>
      <PayLines name="more" label="Extra pay this month" lines={slip.extras} offered={EXTRAS} />
      <PayLines name="less" label="Held back this month" lines={slip.cuts} offered={DEDUCTIONS} />
      <Field id="note" label="Note" optional hint="It is printed on the payslip."><Input id="note" name="note" defaultValue={slip.note ?? ''} maxLength={200} aria-describedby="note-hint" /></Field>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save and work out'}</Button>
    </form>
  )
}
