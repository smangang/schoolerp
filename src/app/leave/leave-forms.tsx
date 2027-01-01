'use client'
import { useRef, useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { KIND_LABEL, LEAVE_KINDS, type LeaveStatus } from '@/lib/leave'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { decideLeave, requestLeave, withdrawLeave } from './actions'

export function LeaveForm() {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  // A new id for each request, and the same one when a failed send is repeated.
  const [id, setId] = useState(randomId)
  return (
    <form ref={form} className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => requestLeave(id, data), () => {
        form.current?.reset()
        setId(randomId())
      })
    }}>
      <Field id="kind" label="Kind of leave">
        <Select id="kind" name="kind" required defaultValue="">
          <option value="" disabled>Choose</option>
          {LEAVE_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
        </Select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="starts" label="First day"><Input id="starts" name="starts" type="date" required /></Field>
        <Field id="ends" label="Last day" optional hint="Leave it empty for one day."><Input id="ends" name="ends" type="date" aria-describedby="ends-hint" /></Field>
      </div>
      <label className="flex items-center gap-3"><input type="checkbox" name="half" className="size-5 shrink-0 accent-primary" />Half a day only</label>
      <Field id="reason" label="Reason" hint="Only the super admin and HR read it."><Textarea id="reason" name="reason" rows={3} maxLength={500} required aria-describedby="reason-hint" /></Field>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Sending…' : 'Ask for leave'}</Button>
    </form>
  )
}

export function Withdraw({ id }: { id: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="mt-2 space-y-2">
      <button type="button" disabled={pending} className="text-destructive underline underline-offset-4" onClick={() => {
        if (window.confirm('Withdraw this request?')) run(() => withdrawLeave(id))
      }}>{pending ? 'Withdrawing…' : 'Withdraw'}</button>
      {message?.failed && <Message message={message} />}
    </div>
  )
}

/** Both answers for a new request, or the other one to change a decision. */
export function Decide({ id, name, status }: { id: string; name: string; status: LeaveStatus }) {
  const { message, pending, run } = useAction()
  const [open, setOpen] = useState(status === 'Pending')
  const [reply, setReply] = useState('')
  if (!open) return <button type="button" className="mt-1 text-primary underline underline-offset-4" onClick={() => setOpen(true)}>Change decision</button>
  const answer = (approve: boolean) => run(() => decideLeave(id, approve, reply), () => setOpen(false))
  return (
    <div className="mt-4 space-y-3">
      <Field id={`reply-${id}`} label={`Reply to ${name}`} optional><Input id={`reply-${id}`} value={reply} maxLength={500} onChange={(event) => setReply(event.target.value)} /></Field>
      <div className="flex flex-wrap gap-3">
        {status !== 'Approved' && <Button type="button" disabled={pending} onClick={() => answer(true)}>Approve</Button>}
        {status !== 'Declined' && <Button type="button" variant="outline" disabled={pending} onClick={() => answer(false)}>Decline</Button>}
        {status !== 'Pending' && <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Keep it</Button>}
      </div>
      {message?.failed && <Message message={message} />}
    </div>
  )
}
