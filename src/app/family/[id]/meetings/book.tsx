'use client'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { useAction } from '@/lib/use-action'
import { bookSlot, cancelSlot } from './actions'

interface Props { meeting: string; student: string; teacher: { id: string; name: string }; booked: string | null; free: { value: string; label: string }[] }

export function Book({ meeting, student, teacher, booked, free }: Props) {
  const { message, pending, run } = useAction()
  const [slot, setSlot] = useState('')
  // The chosen time may be gone after a refresh.
  const chosen = free.some(({ value }) => value === slot) ? slot : ''
  return (
    <form className="mt-3 space-y-3" onSubmit={(event) => {
      event.preventDefault()
      run(() => bookSlot(meeting, teacher.id, student, chosen), () => setSlot(''))
    }}>
      {free.length > 0 ? (
        <div className="flex gap-3">
          <Select aria-label={`Time with ${teacher.name}`} required value={chosen} disabled={pending} onChange={(event) => setSlot(event.target.value)}>
            <option value="" disabled>{booked ? 'Another time' : 'Choose a time'}</option>
            {free.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Button disabled={pending} variant={booked ? 'outline' : 'default'}>{pending ? 'Saving…' : booked ? 'Move' : 'Book'}</Button>
        </div>
      ) : !booked && <p className="text-wait">No free times left. Please call the school.</p>}
      {booked && <button type="button" disabled={pending} className="text-destructive underline underline-offset-4" onClick={() => {
        if (window.confirm(`Cancel your time with ${teacher.name}?`)) run(() => cancelSlot(meeting, teacher.id, student))
      }}>Cancel this time</button>}
      <Message message={message} />
    </form>
  )
}
