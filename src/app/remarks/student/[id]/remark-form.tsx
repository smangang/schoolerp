'use client'
import { useRef, useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { randomId } from '@/lib/random-id'
import { MAX_BODY } from '@/lib/remarks'
import { useAction } from '@/lib/use-action'
import { addRemark, deleteRemark } from '../../actions'

const READERS = [
  { value: 'school', label: 'School only', hint: 'This student’s teachers and the super admin' },
  { value: 'family', label: 'Student and parents too', hint: 'They see it on their overview' },
]

export function RemarkForm({ student }: { student: string }) {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  // A new id for each remark, and the same one when a failed send is repeated.
  const [id, setId] = useState(randomId)
  return (
    <form ref={form} className="space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => addRemark(id, student, data), () => {
        form.current?.reset()
        setId(randomId())
      })
    }}>
      <Field id="body" label="New remark"><Textarea id="body" name="body" rows={4} maxLength={MAX_BODY} required /></Field>
      <fieldset>
        <legend className="font-semibold">Who can read it?</legend>
        {READERS.map(({ value, label, hint }) => (
          <label key={value} className="mt-2 flex cursor-pointer items-start gap-3">
            <input type="radio" name="readers" value={value} required className="mt-1 size-5 shrink-0 accent-primary" />
            <span>{label}<span className="block text-muted-foreground">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save remark'}</Button>
    </form>
  )
}

export function DeleteRemark({ id }: { id: string }) {
  const { message, pending, run } = useAction()
  return (
    <>
      <button type="button" disabled={pending} className="text-destructive underline underline-offset-4" onClick={() => {
        if (window.confirm('Delete this remark?')) run(() => deleteRemark(id))
      }}>{pending ? 'Deleting…' : 'Delete'}</button>
      {message?.failed && <Message message={message} />}
    </>
  )
}
