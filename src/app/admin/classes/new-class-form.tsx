'use client'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { saveClass } from './actions'
import { ClassFields } from './class-fields'

export function NewClassForm({ classes }: { classes: { id: string; name: string }[] }) {
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      run(() => saveClass(null, form))
    }}>
      <h2 className="text-xl font-bold">Add a class</h2>
      <ClassFields after={classes.at(-1)?.id ?? ''} others={classes} />
      <Button disabled={pending}>{pending ? 'Adding…' : 'Add class'}</Button>
      <Message message={message} />
    </form>
  )
}
