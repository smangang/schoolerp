'use client'
import { useId, useRef } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Holiday } from '@/lib/holidays'
import { useAction } from '@/lib/use-action'
import { deleteHoliday, saveHoliday } from './actions'

export function HolidayForm({ saved }: { saved?: Holiday }) {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  // The page holds one form for each holiday.
  const id = useId()
  return (
    <form ref={form} aria-label={saved ? `Change ${saved.name}` : 'Add a holiday'} className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveHoliday(saved?.id ?? null, data), () => { if (!saved) form.current?.reset() })
    }}>
      <Field id={`${id}name`} label="Name"><Input id={`${id}name`} name="name" defaultValue={saved?.name} placeholder={saved ? undefined : 'Republic Day'} maxLength={80} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}starts`} label="First day"><Input id={`${id}starts`} name="starts" type="date" defaultValue={saved?.starts} required /></Field>
        <Field id={`${id}ends`} label="Last day" optional hint="Leave it empty for one day."><Input id={`${id}ends`} name="ends" type="date" defaultValue={saved?.ends} aria-describedby={`${id}ends-hint`} /></Field>
      </div>
      <label className="flex items-center gap-3"><input type="checkbox" name="staff_works" defaultChecked={saved && !saved.staff_off} className="size-5 shrink-0 accent-primary" />Only the students are off, the staff work</label>
      <Message message={message} />
      <div className="flex flex-wrap items-center gap-5">
        <Button disabled={pending}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Add holiday'}</Button>
        {saved && <button type="button" disabled={pending} className="text-destructive underline underline-offset-4" onClick={() => { if (window.confirm(`Delete ${saved.name}? These become school days again.`)) run(() => deleteHoliday(saved.id)) }}>Delete</button>}
      </div>
    </form>
  )
}
