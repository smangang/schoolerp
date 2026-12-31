'use client'
import { useRef, useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { billName, FREQUENCY_LABEL, money, type Bill } from '@/lib/fees'
import { useAction } from '@/lib/use-action'
import { addCharge, removeBill, saveOwnFee, setDiscount } from '../../actions'
import type { Fee } from '../../data'

export function AddCharge({ student, today }: { student: string; today: string }) {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  return (
    <section aria-labelledby="charge-title">
      <h2 id="charge-title" className="text-xl font-bold">Add a charge</h2>
      <p className="mb-3 text-muted-foreground">For a late fee, or dues from before this portal.</p>
      <form ref={form} className="space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(() => addCharge(student, data), () => form.current?.reset())
      }}>
        <Field id="charge" label="What for"><Input id="charge" name="charge" maxLength={60} required /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field id="charge-amount" label="Amount in ₹"><Input id="charge-amount" name="amount" inputMode="decimal" required /></Field>
          <Field id="charge-due" label="Due"><Input id="charge-due" name="due" type="date" defaultValue={today} required /></Field>
        </div>
        <Message message={message} />
        <Button variant="outline" disabled={pending}>{pending ? 'Adding…' : 'Add charge'}</Button>
      </form>
    </section>
  )
}

export function ChangeBill({ bills }: { bills: Bill[] }) {
  const { message, pending, run } = useAction()
  const [id, setId] = useState(bills[0].id)
  const bill = bills.find((other) => other.id === id) ?? bills[0]
  return (
    <section aria-labelledby="change-title">
      <h2 id="change-title" className="mb-3 text-xl font-bold">Discount or remove a bill</h2>
      <form key={`${bill.id} ${bill.discount}`} className="space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(() => setDiscount(bill.id, data))
      }}>
        <Field id="bill" label="Bill"><Select id="bill" value={bill.id} onChange={(event) => setId(event.target.value)}>{bills.map((other) => <option key={other.id} value={other.id}>{billName(other)}, {money(other.balance)}</option>)}</Select></Field>
        <Field id="discount" label="Discount in ₹"><Input id="discount" name="discount" inputMode="decimal" defaultValue={bill.discount || ''} required /></Field>
        <Field id="reason" label="Reason"><Input id="reason" name="reason" defaultValue={bill.note ?? ''} maxLength={200} /></Field>
        <Message message={message} />
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" disabled={pending}>Save discount</Button>
          {bill.amount_paid === 0 && <Button type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => {
            if (window.confirm(`Remove the bill ${billName(bill)}? This is for bills made by mistake.`)) run(() => removeBill(bill.id))
          }}>Remove bill</Button>}
        </div>
      </form>
    </section>
  )
}

export function OwnFee({ student, fee, own, editable }: { student: string; fee: Fee; own: { amount: number; note: string | null } | null; editable: boolean }) {
  const { message, pending, run } = useAction()
  const pays = own ? (own.amount ? money(own.amount) : 'Does not pay') : fee.optional ? 'Not chosen' : money(fee.amount)
  const line = (
    <span className="flex grow justify-between gap-4">
      <span className="min-w-0"><span className="block font-semibold break-words">{fee.fee_head}</span><span className="text-muted-foreground">{FREQUENCY_LABEL[fee.frequency]}{own?.note && `, ${own.note}`}</span></span>
      <span className="text-right">{pays}{own && !fee.optional && <span className="block text-muted-foreground">usually {money(fee.amount)}</span>}</span>
    </span>
  )
  if (!editable) return <li className="flex px-4 py-3">{line}</li>
  const field = (name: string) => `${name}-${fee.id}`
  return (
    <li>
      <details>
        <summary className="flex cursor-pointer px-4 py-3 hover:bg-muted">{line}</summary>
        <form className="space-y-4 border-t px-4 py-4" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          run(() => saveOwnFee(student, fee.id, data))
        }}>
          <Field id={field('own')} label="This student pays, in ₹" hint={fee.optional ? 'Leave empty if they do not take it.' : 'Leave empty for the usual amount, or 0 if they do not pay it.'}><Input id={field('own')} aria-describedby={`${field('own')}-hint`} name="amount" inputMode="decimal" defaultValue={own?.amount ?? (fee.optional ? fee.amount : '')} /></Field>
          <Field id={field('note')} label="Reason" optional><Input id={field('note')} name="note" defaultValue={own?.note ?? ''} maxLength={200} placeholder={fee.optional ? 'Route 2' : 'Staff child'} /></Field>
          <Message message={message} />
          <Button variant="outline" disabled={pending}>{pending ? 'Saving…' : 'Save amount'}</Button>
        </form>
      </details>
    </li>
  )
}
