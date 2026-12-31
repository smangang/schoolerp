'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { openCheckout } from '@/lib/checkout'
import { formatDate } from '@/lib/dates'
import { billName, money, sum } from '@/lib/fees'
import type { ChildBill } from '../../data'
import { finishPayment, startPayment } from './actions'

const WAITING = 'Your payment is being confirmed. The receipt appears here within a few minutes. Do not pay again.'
const UNSURE = 'If you finished paying, the receipt appears here within a few minutes. If you did not, you can pay again.'
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The unpaid bills, with boxes to tick when they can be paid online. */
export function PayForm({ student, bills, online, today }: { student: string; bills: ChildBill[]; online: boolean; today: string }) {
  const router = useRouter()
  const [skipped, setSkipped] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const chosen = bills.filter(({ id }) => !skipped.includes(id))
  const total = sum(chosen.map(({ balance }) => balance))
  const say = (text: string, failed = false) => setMessage({ text, failed })

  async function pay() {
    const started = await startPayment(student, chosen.map(({ id }) => id), total)
    if (!started.checkout) return say(started.error ?? started.done ?? '', Boolean(started.error))
    const answer = await openCheckout(started.checkout, 'School fees')
    say('Checking your payment…')
    // The bank's answer can take some seconds longer than the payment window.
    for (let i = 0; i < 4; i++) {
      if (i) await pause(3000)
      const { done, error, waiting } = await finishPayment(started.checkout.order, answer)
      if (!waiting) return say(done ?? error ?? '', Boolean(error))
      say(answer ? WAITING : UNSURE)
    }
    // Keeps the button closed while a finished payment is on its way.
    if (answer) await pause(60_000)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    setBusy(true)
    let opened = false
    try {
      await pay()
      opened = true
    } catch {
      say('The connection was lost. If you have paid, the receipt appears here within a few minutes. Reload this page before paying again.', true)
    } finally {
      setBusy(false)
      if (opened) router.refresh()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {bills.length > 0 && (
        <ul className="mt-4 divide-y rounded-lg border bg-card">
          {bills.map((bill) => {
            const row = (
              <>
                {online && <input id={bill.id} type="checkbox" className="size-5 shrink-0 self-center accent-primary" disabled={busy} checked={!skipped.includes(bill.id)} onChange={(event) => setSkipped(event.target.checked ? skipped.filter((id) => id !== bill.id) : [...skipped, bill.id])} />}
                <span className="min-w-0 grow break-words">
                  <span className="font-semibold">{billName(bill)}</span>
                  <span className={bill.due_date < today ? 'block font-semibold text-destructive' : 'block text-muted-foreground'}>{bill.due_date < today ? 'Was due' : 'Due'} {formatDate(bill.due_date)}</span>
                  {bill.amount_paid > 0 && <span className="block text-muted-foreground">{money(bill.amount_paid)} already paid</span>}
                </span>
                <span className="text-lg font-bold tabular-nums">{money(bill.balance)}</span>
              </>
            )
            const look = 'flex items-baseline gap-4 px-4 py-3'
            return <li key={bill.id}>{online ? <label htmlFor={bill.id} className={`${look} hover:bg-muted`}>{row}</label> : <div className={look}>{row}</div>}</li>
          })}
        </ul>
      )}
      <Message message={message} />
      {online && bills.length > 0 && <Button disabled={busy || !chosen.length}>{busy ? 'Paying…' : chosen.length ? `Pay ${money(total)} online` : 'Tick the bills to pay'}</Button>}
    </form>
  )
}
