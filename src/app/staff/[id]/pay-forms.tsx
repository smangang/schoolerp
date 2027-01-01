'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { PayLines } from '@/components/pay-lines'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ALLOWANCES, DEDUCTIONS } from '@/lib/payroll'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { addAdvance, changeAdvance, deleteEmployee, deleteSalary, setSalary } from '../actions'
import type { Advance, Salary } from '../data'

/** Starts from the salary that counts now, so that a rise changes only what is different. */
export function SalaryForm({ employee, current, month }: { employee: string; current?: Salary; month: string }) {
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => setSalary(employee, data))
    }}>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="month" label="From the month"><Input id="month" name="month" type="month" defaultValue={month} placeholder="2027-01" required /></Field>
        <Field id="basic" label="Basic (₹)"><Input id="basic" name="basic" inputMode="numeric" defaultValue={current?.basic} maxLength={12} autoComplete="off" required /></Field>
        <Field id="da" label="Dearness (₹)" optional><Input id="da" name="da" inputMode="numeric" defaultValue={current?.da || ''} maxLength={12} autoComplete="off" /></Field>
      </div>
      <PayLines name="allowance" label="Allowances each month" lines={current?.allowances ?? []} offered={ALLOWANCES} />
      <PayLines name="deduction" label="Held back each month" hint="PF, professional tax and advances are worked out by the portal. Do not enter them here." lines={current?.deductions ?? []} offered={DEDUCTIONS} />
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save salary'}</Button>
    </form>
  )
}

export function RemoveSalary({ employee, starts, name }: { employee: string; starts: string; name: string }) {
  const { message, pending, run } = useAction()
  return (
    <span><button type="button" disabled={pending} className="text-destructive underline underline-offset-4" onClick={() => { if (window.confirm(`Remove the salary from ${name}?`)) run(() => deleteSalary(employee, starts)) }}>Remove</button>{message?.failed && <Message message={message} />}</span>
  )
}

export function AdvanceForm({ employee, now }: { employee: string; now: string }) {
  const { message, pending, run } = useAction()
  const [id, setId] = useState(randomId)
  return (
    <form key={id} className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => addAdvance(employee, id, data), () => setId(randomId()))
    }}>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="given_on" label="Given on"><Input id="given_on" name="given_on" type="date" max={now} defaultValue={now} required /></Field>
        <Field id="amount" label="Amount (₹)"><Input id="amount" name="amount" inputMode="numeric" maxLength={12} autoComplete="off" required /></Field>
        <Field id="monthly" label="Held back a month (₹)"><Input id="monthly" name="monthly" inputMode="numeric" maxLength={12} autoComplete="off" required /></Field>
      </div>
      <Field id="advance_note" label="Note" optional><Input id="advance_note" name="note" maxLength={200} /></Field>
      <Message message={message} />
      <Button variant="outline" disabled={pending}>{pending ? 'Saving…' : 'Note the advance'}</Button>
    </form>
  )
}

export function ChangeAdvance({ advance }: { advance: Advance }) {
  const { message, pending, run } = useAction()
  const [monthly, setMonthly] = useState(String(advance.monthly))
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">Held back a month (₹)<Input value={monthly} onChange={(event) => setMonthly(event.target.value)} inputMode="numeric" maxLength={12} className="w-32" /></label>
        <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => changeAdvance(advance.id, monthly, false))}>Save</Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => { if (window.confirm('End this advance? What is left is then no longer held back.')) run(() => changeAdvance(advance.id, String(advance.monthly), true)) }}>End it</Button>
      </div>
      <Message message={message} />
    </div>
  )
}

export function DeleteRecord({ employee, name }: { employee: string; name: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <Button type="button" variant="destructive" disabled={pending} onClick={() => { if (window.confirm(`Delete the record of ${name}? This cannot be undone.`)) run(() => deleteEmployee(employee)) }}>Delete this record</Button>
      <Message message={message} />
    </div>
  )
}
