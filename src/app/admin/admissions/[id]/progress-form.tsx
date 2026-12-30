'use client'
import { useState, useTransition } from 'react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { STATUS_LABEL, STATUSES, type AdmissionStatus } from '@/lib/admission-form'
import { deleteAdmission, saveProgress } from './actions'

export function ProgressForm({ id, name, status, note, canDelete }: {
  id: string
  name: string
  status: AdmissionStatus
  note: string
  canDelete: boolean
}) {
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [pending, startTransition] = useTransition()

  const run = (action: () => Promise<{ error?: string }>) => {
    setMessage(null)
    startTransition(async () => {
      const result = await action()
      setMessage(result?.error ? { text: result.error, failed: true } : { text: 'Saved', failed: false })
    })
  }

  return (
    <form
      className="space-y-5 self-start rounded-lg border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        run(() => saveProgress(id, String(form.get('status')), String(form.get('note'))))
      }}
    >
      <Field id="status" label="Status">
        <Select id="status" name="status" defaultValue={status}>
          {STATUSES.map((value) => <option key={value} value={value}>{STATUS_LABEL[value]}</option>)}
        </Select>
      </Field>
      <Field id="note" label="Office note" hint="Only the school office sees this.">
        <Textarea id="note" name="note" rows={5} maxLength={2000} defaultValue={note} aria-describedby="note-hint" />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
        {canDelete && (
          <Button type="button" variant="outline" disabled={pending} className="text-destructive" onClick={() => {
            if (window.confirm(`Delete the application for ${name} and its documents? This cannot be undone.`)) run(() => deleteAdmission(id))
          }}>Delete</Button>
        )}
      </div>
      <p role="status" className={message?.failed ? 'text-destructive' : 'text-open'}>{message?.text}</p>
    </form>
  )
}
