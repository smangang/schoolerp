'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { FilePicker, useFiles } from '@/components/file-picker'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { NEW_CATEGORY, PAID_BY, PAID_BY_LABEL, type ExpenseText } from '@/lib/expenses'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { addExpense, changeExpense } from './actions'

export interface SavedExpense extends ExpenseText { expense_no: number; bill_paths: string[] }

/** Enters a new expense, or changes the `saved` one. */
export function ExpenseForm({ categories, now, saved }: { categories: string[]; now: string; saved?: SavedExpense }) {
  const { message, pending, run } = useAction()
  const [id] = useState(randomId)
  const [category, setCategory] = useState(saved?.category ?? '')
  const list = useFiles(saved?.bill_paths)
  return (
    <form className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(async () => {
        const wrong = await list.addTo(data)
        if (wrong) return { error: wrong }
        return saved ? changeExpense(saved.expense_no, data) : addExpense(id, data)
      })
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="amount" label="Amount in rupees"><Input id="amount" name="amount" inputMode="decimal" autoComplete="off" defaultValue={saved?.amount} placeholder="1200" maxLength={16} required /></Field>
        <Field id="spent_on" label="Paid on"><Input id="spent_on" name="spent_on" type="date" max={now} defaultValue={saved?.spent_on ?? now} required /></Field>
        <Field id="paid_to" label="Paid to"><Input id="paid_to" name="paid_to" defaultValue={saved?.paid_to} placeholder="Name of the shop or person" maxLength={120} required /></Field>
        <Field id="category" label="What it was for">
          <Select id="category" name="category" required value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="" disabled>Choose</option>
            {categories.map((name) => <option key={name}>{name}</option>)}
            <option value={NEW_CATEGORY}>Something else…</option>
          </Select>
        </Field>
        {category === NEW_CATEGORY && <Field id="new_category" label="Name of the new kind" hint="It is offered in this list from now on."><Input id="new_category" name="new_category" aria-describedby="new_category-hint" maxLength={40} autoFocus required /></Field>}
        <Field id="paid_by" label="How it was paid">
          <Select id="paid_by" name="paid_by" required defaultValue={saved?.paid_by ?? 'Cash'}>{PAID_BY.map((way) => <option key={way} value={way}>{PAID_BY_LABEL[way]}</option>)}</Select>
        </Field>
        <Field id="reference" label="Bill, cheque or UPI number" optional><Input id="reference" name="reference" defaultValue={saved?.reference ?? ''} maxLength={60} /></Field>
      </div>
      <Field id="note" label="Note" optional><Textarea id="note" name="note" rows={2} maxLength={500} defaultValue={saved?.note ?? ''} /></Field>
      <FilePicker list={list} label="Photo or PDF of the bill" hint="A phone can take the photo directly." folder={`/fees/expenses/${saved?.expense_no}/files`} pending={pending} />
      <Message message={message} />
      <Button disabled={pending || Boolean(list.problem)}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Add expense'}</Button>
    </form>
  )
}
