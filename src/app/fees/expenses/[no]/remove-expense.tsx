'use client'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAction } from '@/lib/use-action'
import { removeExpense } from '../actions'

export function RemoveExpense({ no }: { no: number }) {
  const { message, pending, run } = useAction()
  return (
    <details className="mt-10 max-w-xl">
      <summary className="cursor-pointer text-destructive underline underline-offset-4">Remove this expense</summary>
      <form className="mt-4 space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(() => removeExpense(no, data))
      }}>
        <Field id="reason" label="Reason" hint="The expense no longer counts in any total, but stays on record as removed. This cannot be undone.">
          <Input id="reason" name="reason" aria-describedby="reason-hint" maxLength={200} required />
        </Field>
        <Message message={message} />
        <Button variant="destructive" disabled={pending}>{pending ? 'Removing…' : 'Remove expense'}</Button>
      </form>
    </details>
  )
}
