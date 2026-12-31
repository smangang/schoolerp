'use client'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAction } from '@/lib/use-action'
import { cancelCertificate } from '../actions'

export function CancelCertificate({ id, transfer }: { id: string; transfer: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <details className="mt-10 max-w-xl">
      <summary className="cursor-pointer text-destructive underline underline-offset-4">Cancel this certificate</summary>
      <form className="mt-4 space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(() => cancelCertificate(id, data))
      }}>
        <Field id="reason" label="Reason" hint={`It stays on record, marked as cancelled. ${transfer ? 'The student is put back in the class. ' : ''}Take the printed copy back. This cannot be undone.`}>
          <Input id="reason" name="reason" aria-describedby="reason-hint" maxLength={200} required />
        </Field>
        <Message message={message} />
        <Button variant="destructive" disabled={pending}>{pending ? 'Cancelling…' : 'Cancel certificate'}</Button>
      </form>
    </details>
  )
}
