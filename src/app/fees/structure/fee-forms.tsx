'use client'
import { useRef, useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { FREQUENCIES, FREQUENCY_LABEL } from '@/lib/fees'
import { useAction } from '@/lib/use-action'
import { addFee, changeFee, copyFees, removeFee } from '../actions'
import type { Fee } from '../data'

const box = 'size-5 accent-primary'

export function CopyFees({ from, name }: { from: string; name: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="mb-6 space-y-3">
      <Button variant="outline" disabled={pending} onClick={() => run(() => copyFees(from))}>Copy the fees of {name}</Button>
      <Message message={message} />
    </div>
  )
}

export function AddFee({ classes }: { classes: { id: string; name: string }[] }) {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  const [ticked, setTicked] = useState<string[]>([])
  return (
    <form ref={form} className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => addFee(data), () => { form.current?.reset(); setTicked([]) })
    }}>
      <h2 className="text-xl font-bold">Add a fee</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field id="fee_head" label="Name"><Input id="fee_head" name="fee_head" placeholder="Tuition" maxLength={60} required /></Field>
        <Field id="amount" label="Amount in ₹"><Input id="amount" name="amount" inputMode="decimal" required /></Field>
        <Field id="frequency" label="Charged">
          <Select id="frequency" name="frequency">{FREQUENCIES.map((value) => <option key={value} value={value}>{FREQUENCY_LABEL[value]}</option>)}</Select>
        </Field>
        <Field id="due_day" label="Due by day of the month"><Input id="due_day" name="due_day" type="number" min={1} max={28} defaultValue={10} required /></Field>
      </div>
      <label htmlFor="optional" className="flex items-center gap-3"><input id="optional" name="optional" type="checkbox" className={box} />Only for students I choose, such as the bus</label>
      <fieldset>
        <legend className="mb-2 font-semibold">Classes that pay this amount</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {classes.map(({ id, name }) => (
            <label key={id} htmlFor={`class-${id}`} className="flex items-center gap-2">
              <input id={`class-${id}`} name="classes" value={id} type="checkbox" className={box} checked={ticked.includes(id)} onChange={(event) => setTicked(event.target.checked ? [...ticked, id] : ticked.filter((other) => other !== id))} />{name}
            </label>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setTicked(ticked.length === classes.length ? [] : classes.map(({ id }) => id))}>{ticked.length === classes.length ? 'Untick all' : 'Tick all'}</Button>
      </fieldset>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Adding…' : 'Add fee'}</Button>
    </form>
  )
}

export function ChangeFee({ fee, children }: { fee: Fee; children: React.ReactNode }) {
  const { message, pending, run } = useAction()
  const id = (name: string) => `${name}-${fee.id}`
  return (
    <details>
      <summary className="flex cursor-pointer items-center gap-4 px-4 py-3 hover:bg-muted">{children}<span className="text-primary underline underline-offset-4">Change</span></summary>
      <form className="space-y-4 border-t px-4 py-4" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(() => changeFee(fee.id, data))
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={id('amount')} label="Amount in ₹"><Input id={id('amount')} name="amount" inputMode="decimal" defaultValue={fee.amount} required /></Field>
          <Field id={id('due')} label="Due by day of the month"><Input id={id('due')} name="due_day" type="number" min={1} max={28} defaultValue={fee.due_day} required /></Field>
        </div>
        <label htmlFor={id('optional')} className="flex items-center gap-3"><input id={id('optional')} name="optional" type="checkbox" defaultChecked={fee.optional} className={box} />Only for students I choose</label>
        <Message message={message} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>{pending ? 'Saving…' : 'Save fee'}</Button>
          <Button type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => {
            if (window.confirm(`Stop charging ${fee.fee_head} to this class? Bills already made stay. Amounts set for single students are removed too.`)) run(() => removeFee(fee.id))
          }}>Remove fee</Button>
        </div>
      </form>
    </details>
  )
}
