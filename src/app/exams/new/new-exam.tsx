'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_MARKS } from '@/lib/exams'
import { useAction } from '@/lib/use-action'
import { createExam } from '../actions'

export function NewExam({ classes, pass, without }: { classes: { id: string; name: string }[]; pass: number; without: string[] }) {
  const { message, pending, run } = useAction()
  const [ticked, setTicked] = useState(classes.map(({ id }) => id))
  return (
    <form className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => createExam(data))
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="name" label="Name"><Input id="name" name="name" placeholder="Half-yearly exam" maxLength={80} required /></Field>
        <Field id="term" label="Term"><Input id="term" name="term" placeholder="Term 1" maxLength={40} required /></Field>
        <Field id="max" label="Maximum marks" hint="For every paper. You can change single papers later."><Input id="max" name="max" type="number" min={1} max={MAX_MARKS} defaultValue={100} aria-describedby="max-hint" required /></Field>
        <Field id="pass" label="Pass mark in %" hint="Needed in each subject."><Input id="pass" name="pass" type="number" min={0} max={100} defaultValue={pass} aria-describedby="pass-hint" required /></Field>
      </div>
      <fieldset>
        <legend className="mb-2 font-semibold">Classes that take it</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {classes.map(({ id, name }) => (
            <label key={id} htmlFor={`class-${id}`} className="flex items-center gap-2">
              <input id={`class-${id}`} name="classes" value={id} type="checkbox" className="size-5 accent-primary" checked={ticked.includes(id)} onChange={(event) => setTicked(event.target.checked ? [...ticked, id] : ticked.filter((other) => other !== id))} />{name}
            </label>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setTicked(ticked.length === classes.length ? [] : classes.map(({ id }) => id))}>{ticked.length === classes.length ? 'Untick all' : 'Tick all'}</Button>
        {without.length > 0 && <p className="mt-3 text-muted-foreground">Not listed because they have no subjects: {without.join(', ')}</p>}
      </fieldset>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Adding…' : 'Add exam'}</Button>
    </form>
  )
}
