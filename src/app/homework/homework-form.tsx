'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { checkFiles, fileLabels, MAX_FILES } from '@/lib/homework'
import { randomId } from '@/lib/random-id'
import { shrinkImage } from '@/lib/shrink-image'
import { useAction } from '@/lib/use-action'
import { changeHomework, setHomework } from './actions'
import type { Target } from './data'

/** Wide enough to read a photographed page. */
const PHOTO_SIDE = 2000

export interface Saved { id: string; title: string; description: string | null; due_date: string | null; attachment_paths: string[] }

/** Sets new homework when it gets `targets`, or changes the `saved` one. */
export function HomeworkForm({ targets, saved }: { targets?: Target[]; saved?: Saved }) {
  const { message, pending, run } = useAction()
  const [id] = useState(() => saved?.id ?? randomId())
  const [kept, setKept] = useState(() => fileLabels(saved?.attachment_paths ?? []))
  const [files, setFiles] = useState<File[]>([])
  const problem = checkFiles([], kept.length + files.length)
  return (
    <form className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      data.delete('picker')
      run(async () => {
        const small = await Promise.all(files.map((file) => shrinkImage(file, PHOTO_SIDE)))
        const wrong = checkFiles(small, kept.length)
        if (wrong) return { error: wrong }
        for (const file of small) data.append('files', file)
        for (const { name } of kept) data.append('keep', name)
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
      <Field id="picker" label="Photos and PDFs" optional hint={`Up to ${MAX_FILES} files. Save Word files as PDF first.`}>
        <Input id="picker" name="picker" type="file" accept="image/*,application/pdf" multiple aria-describedby="picker-hint" className="h-auto py-2 file:mr-3 file:font-semibold" onChange={(event) => {
          setFiles([...files, ...(event.target.files ?? [])])
          event.target.value = ''
        }} />
      </Field>
      {kept.length + files.length > 0 && (
        <ul aria-label="Attached files" className="divide-y rounded-md border">
          {kept.map(({ name, label }) => (
            <li key={name} className="flex items-center justify-between gap-4 px-3 py-2">
              <a href={`/homework/${id}/files/${name}`} target="_blank" className="text-primary underline underline-offset-4">{label}</a>
              <button type="button" disabled={pending} aria-label={`Remove ${label}`} className="text-destructive underline underline-offset-4" onClick={() => setKept(kept.filter((file) => file.name !== name))}>Remove</button>
            </li>
          ))}
          {files.map((file, i) => (
            <li key={i} className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="min-w-0 break-all">{file.name}</span>
              <button type="button" disabled={pending} aria-label={`Remove ${file.name}`} className="text-destructive underline underline-offset-4" onClick={() => setFiles(files.filter((_, at) => at !== i))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="text-destructive">{problem}</p>}
      <Message message={message} />
      <Button disabled={pending || Boolean(problem)}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Set homework'}</Button>
    </form>
  )
}
