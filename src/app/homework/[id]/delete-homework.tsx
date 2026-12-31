'use client'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { deleteHomework } from '../actions'

export function DeleteHomework({ id, title }: { id: string; title: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="mt-6 space-y-3">
      <Button variant="outline" className="text-destructive" disabled={pending} onClick={() => {
        if (window.confirm(`Delete “${title}” and its files?`)) run(() => deleteHomework(id))
      }}>{pending ? 'Deleting…' : 'Delete homework'}</Button>
      <Message message={message} />
    </div>
  )
}
