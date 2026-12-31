'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatDate } from '@/lib/dates'
import { billName, COUNTER_MODES, MODE_LABEL, money, parseMoney, spread, sum, type Bill, type PaymentMode } from '@/lib/fees'
import { useAction } from '@/lib/use-action'
import { collectFees } from '../../actions'

/** crypto.randomUUID is missing on the school network, because its address is not https. */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

export function CollectForm({ student, bills, today }: { student: string; bills: Bill[]; today: string }) {
  const { message, pending, run } = useAction()
  const [skipped, setSkipped] = useState<string[]>([])
  const [typed, setTyped] = useState<string | null>(null)
  const [mode, setMode] = useState<PaymentMode>('Cash')
  const [reference, setReference] = useState('')
  const [receipt, setReceipt] = useState<string | null>(null)
  const chosen = bills.filter(({ id }) => !skipped.includes(id))
  const total = sum(chosen.map(({ balance }) => balance))
  const amount = typed === null ? total : parseMoney(typed)
  const parts = amount === null ? null : spread(amount, chosen)
  const paying = new Map(parts?.map((part) => [part.bill, part.amount]))
  const problem = !chosen.length ? 'Tick the bills being paid.' : amount === null ? 'Enter the amount in rupees.' : !parts ? `That is more than the ${money(total)} ticked.` : !amount ? 'Enter the amount received.' : null

  return (
    <form aria-label="Take a payment" className="space-y-5" onSubmit={(event) => {
      event.preventDefault()
      if (problem || !parts) return
      // Kept for a retry after a lost answer, so the money is not taken twice.
      const id = receipt ?? newId()
      setReceipt(id)
      run(() => collectFees({ receipt: id, student, parts, mode, reference: mode === 'Cash' ? '' : reference }))
    }}>
      <ul className="divide-y rounded-lg border bg-card">
        {bills.map((bill) => {
          const part = paying.get(bill.id) ?? 0
          return (
            <li key={bill.id}>
              <label htmlFor={bill.id} className="flex items-center gap-4 px-4 py-3 hover:bg-muted">
                <input id={bill.id} type="checkbox" className="size-5 shrink-0 accent-primary" checked={!skipped.includes(bill.id)} onChange={(event) => {
                  setSkipped(event.target.checked ? skipped.filter((id) => id !== bill.id) : [...skipped, bill.id])
                  setTyped(null)
                }} />
                <span className="min-w-0 grow">
                  <span className="block font-semibold break-words">{billName(bill)}</span>
                  <span className={bill.due_date < today ? 'text-destructive' : 'text-muted-foreground'}>{bill.due_date < today ? 'Overdue since' : 'Due'} {formatDate(bill.due_date)}</span>
                  {(bill.discount > 0 || bill.amount_paid > 0) && <span className="block text-muted-foreground">{money(bill.amount_due)}{bill.discount > 0 && `, less ${money(bill.discount)} discount`}{bill.amount_paid > 0 && `, ${money(bill.amount_paid)} paid`}</span>}
                </span>
                <span className="text-right"><span className="block font-semibold">{money(bill.balance)}</span>{parts && part < bill.balance && !skipped.includes(bill.id) && <span className="text-wait">{part ? `${money(part)} now` : 'Not now'}</span>}</span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="received" label="Amount received in ₹"><Input id="received" inputMode="decimal" autoComplete="off" value={typed ?? String(total)} onChange={(event) => setTyped(event.target.value)} className="text-xl font-bold" /></Field>
        <Field id="mode" label="Paid by">
          <Select id="mode" value={mode} onChange={(event) => setMode(event.target.value as PaymentMode)}>{COUNTER_MODES.map((value) => <option key={value} value={value}>{MODE_LABEL[value]}</option>)}</Select>
        </Field>
      </div>
      {mode !== 'Cash' && <Field id="reference" label="Transaction number"><Input id="reference" autoComplete="off" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={60} required /></Field>}
      {problem && <p role="alert" className="font-semibold text-wait">{problem}</p>}
      <Message message={message} />
      <Button disabled={pending || Boolean(problem)}>{pending ? 'Saving…' : problem ? 'Take payment' : `Take ${money(amount!)} and make a receipt`}</Button>
    </form>
  )
}
