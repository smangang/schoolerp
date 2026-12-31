'use client'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { setPublished } from '../actions'

export function Publish({ exam, name, published, open }: { exam: string; name: string; published: boolean; open: number }) {
  const { message, pending, run } = useAction()
  const question = published
    ? `Open the marks of ${name} again? Report cards already printed may no longer match. They cannot be printed until you publish again.`
    : `Publish the results of ${name}?${open ? ` ${open === 1 ? '1 section still has' : `${open} sections still have`} marks missing. A student with some marks missing gets a report card without a result, and one with no marks gets none.` : ''} Nobody can change marks after this unless you open them again.`
  return (
    <div className="mt-4 space-y-3">
      <Button variant={published ? 'outline' : 'default'} disabled={pending} onClick={() => { if (window.confirm(question)) run(() => setPublished(exam, !published)) }}>
        {pending ? 'Saving…' : published ? 'Open marks again' : 'Publish results'}
      </Button>
      <Message message={message} />
    </div>
  )
}
