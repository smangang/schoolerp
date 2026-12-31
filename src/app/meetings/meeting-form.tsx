'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { SLOT_MINUTES } from '@/lib/meetings'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { deleteMeeting, saveMeeting } from './actions'

export interface SavedMeeting { id: string; title: string; note: string | null; held_on: string; starts: string; ends: string; slot_minutes: number; classes: string[] }

export function MeetingForm({ classes, first, saved }: { classes: { id: string; name: string }[]; first: string; saved?: SavedMeeting }) {
  const { message, pending, run } = useAction()
  const [id] = useState(() => saved?.id ?? randomId())
  const [ticked, setTicked] = useState(() => saved?.classes ?? classes.map((row) => row.id))
  const all = ticked.length === classes.length
  return (
    <form className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveMeeting(id, data))
    }}>
      <Field id="title" label="Title"><Input id="title" name="title" defaultValue={saved?.title ?? 'Parent-teacher meeting'} maxLength={80} required /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="day" label="Day"><Input id="day" name="day" type="date" min={saved ? undefined : first} defaultValue={saved?.held_on} required /></Field>
        <Field id="minutes" label="Time for each parent">
          <Select id="minutes" name="minutes" defaultValue={saved?.slot_minutes ?? 10}>{SLOT_MINUTES.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</Select>
        </Field>
        <Field id="starts" label="Starts"><Input id="starts" name="starts" type="time" defaultValue={saved?.starts ?? '09:00'} required /></Field>
        <Field id="ends" label="Ends"><Input id="ends" name="ends" type="time" defaultValue={saved?.ends ?? '12:00'} required /></Field>
      </div>
      <Field id="note" label="Note for parents" optional hint="Such as where to come and what to bring."><Textarea id="note" name="note" rows={2} maxLength={500} defaultValue={saved?.note ?? ''} aria-describedby="note-hint" /></Field>
      <fieldset>
        <legend className="mb-2 font-semibold">Classes that take part</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {classes.map((row) => (
            <label key={row.id} className="flex items-center gap-2">
              <input name="classes" value={row.id} type="checkbox" className="size-5 accent-primary" checked={ticked.includes(row.id)} onChange={(event) => setTicked(event.target.checked ? [...ticked, row.id] : ticked.filter((other) => other !== row.id))} />{row.name}
            </label>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setTicked(all ? [] : classes.map((row) => row.id))}>{all ? 'Untick all' : 'Tick all'}</Button>
      </fieldset>
      <Message message={message} />
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Add meeting'}</Button>
        {saved && <Button type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => {
          if (window.confirm(`Delete “${saved.title}” and every booked time? The portal does not tell the parents.`)) run(() => deleteMeeting(id))
        }}>Delete meeting</Button>}
      </div>
    </form>
  )
}
