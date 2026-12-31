'use client'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { useAction } from '@/lib/use-action'
import { freeSlot, holdSlot } from './actions'

interface Slot { meeting: string; teacher: string; slot: string }
const link = 'underline underline-offset-4'

/** Fills a free time for a parent who called, or keeps it free. */
export function HoldSlot({ meeting, teacher, slot, time, students }: Slot & { time: string; students: { id: string; full_name: string; section: string }[] }) {
  const { message, pending, run } = useAction()
  const [open, setOpen] = useState(false)
  const [student, setStudent] = useState('')
  if (!open) return <button type="button" aria-label={`Fill ${time}`} className={`${link} text-primary`} onClick={() => setOpen(true)}>Fill</button>
  const sections = [...new Set(students.map(({ section }) => section))]
  return (
    <span className="grid gap-2 sm:w-64">
      <Select aria-label={`Who comes at ${time}`} value={student} disabled={pending} onChange={(event) => setStudent(event.target.value)}>
        <option value="">Nobody, keep it free</option>
        {sections.map((name) => <optgroup key={name} label={name}>{students.filter(({ section }) => section === name).map(({ id, full_name }) => <option key={id} value={id}>{full_name}</option>)}</optgroup>)}
      </Select>
      <span className="flex gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={() => run(() => holdSlot(meeting, teacher, slot, student))}>{pending ? 'Saving…' : 'Save'}</Button>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Close</Button>
      </span>
      {message?.failed && <Message message={message} />}
    </span>
  )
}

export function FreeSlot({ meeting, teacher, slot, student }: Slot & { student: string | null }) {
  const { message, pending, run } = useAction()
  return (
    <>
      <button type="button" disabled={pending} className={`${link} ${student ? 'text-destructive' : 'text-primary'}`} onClick={() => {
        if (!student || window.confirm(`Cancel the time of ${student}? The portal does not tell the parents.`)) run(() => freeSlot(meeting, teacher, slot))
      }}>{pending ? 'Saving…' : student ? 'Cancel' : 'Open again'}</button>
      {message?.failed && <Message message={message} />}
    </>
  )
}
