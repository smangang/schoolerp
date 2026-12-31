'use client'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAction } from '@/lib/use-action'
import { cancelReceipt } from '../../actions'

export function CancelReceipt({ no, online }: { no: number; online: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <details className="mt-10 max-w-xl">
      <summary className="cursor-pointer text-destructive underline underline-offset-4">Cancel this receipt</summary>
      <form className="mt-4 space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(() => cancelReceipt(no, data))
      }}>
        <Field id="reason" label="Reason" hint={`The receipt stays on record, marked as cancelled, and its bills are owed again. This cannot be undone.${online ? ' Then give the money back under Online payments.' : ''}`}>
          <Input id="reason" name="reason" aria-describedby="reason-hint" maxLength={200} required />
        </Field>
        <Message message={message} />
        <Button variant="destructive" disabled={pending}>{pending ? 'Cancelling…' : 'Cancel receipt'}</Button>
      </form>
    </details>
  )
}
