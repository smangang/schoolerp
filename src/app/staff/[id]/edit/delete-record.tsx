'use client'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { deleteEmployee } from '../../actions'

export function DeleteRecord({ employee, name }: { employee: string; name: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <Button type="button" variant="destructive" disabled={pending} onClick={() => { if (window.confirm(`Delete the record of ${name}? This cannot be undone.`)) run(() => deleteEmployee(employee)) }}>Delete this record</Button>
      <Message message={message} />
    </div>
  )
}
