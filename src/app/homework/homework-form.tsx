'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { FilePicker, useFiles } from '@/components/file-picker'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { changeHomework, setHomework } from './actions'
import type { Target } from './data'

export interface Saved { id: string; title: string; description: string | null; due_date: string | null; attachment_paths: string[] }

/** Sets new homework when it gets `targets`, or changes the `saved` one. */
export function HomeworkForm({ targets, saved }: { targets?: Target[]; saved?: Saved }) {
  const { message, pending, run } = useAction()
  const [id] = useState(() => saved?.id ?? randomId())
  const list = useFiles(saved?.attachment_paths)
  return (
    <form className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(async () => {
        const wrong = await list.addTo(data)
        if (wrong) return { error: wrong }
        return saved ? changeHomework(id, data) : setHomework(id, data)
      })
    }}>
      {targets && (
        <Field id="target" label="Class and subject">
          <Select id="target" name="target" required defaultValue={targets.length === 1 ? targets[0].value : ''}>
            {targets.length > 1 && <option value="" disabled>Choose</option>}
            {targets.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </Field>
      )}
      <Field id="title" label="Title"><Input id="title" name="title" defaultValue={saved?.title} placeholder="Exercise 4.2, questions 1 to 6" maxLength={120} required /></Field>
      <Field id="description" label="Instructions" optional><Textarea id="description" name="description" rows={5} maxLength={4000} defaultValue={saved?.description ?? ''} /></Field>
      <Field id="due_date" label="Due date" optional hint="Leave it empty to share notes that are not handed in."><Input id="due_date" name="due_date" type="date" defaultValue={saved?.due_date ?? ''} aria-describedby="due_date-hint" className="sm:w-52" /></Field>
      <FilePicker list={list} label="Photos and PDFs" hint="Save Word files as PDF first." folder={`/homework/${id}/files`} pending={pending} />
      <Message message={message} />
      <Button disabled={pending || Boolean(list.problem)}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Set homework'}</Button>
    </form>
  )
}
