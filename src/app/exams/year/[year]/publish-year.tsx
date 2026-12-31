'use client'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { publishYear } from '../actions'

export function PublishYear({ year, name, published, incomplete }: { year: string; name: string; published: boolean; incomplete: number }) {
  const { message, pending, run } = useAction()
  const question = published
    ? `Open the year report of ${name} again? Families no longer see it, and cards already printed may no longer match.`
    : `Publish the year report cards of ${name}?${incomplete ? ` ${incomplete === 1 ? '1 student lacks marks and gets' : `${incomplete} students lack marks and get`} a card without a result.` : ''} The exams that count cannot be opened again while the year is published.`
  return (
    <div className="mt-4 space-y-3">
      <Button variant={published ? 'outline' : 'default'} disabled={pending} onClick={() => { if (window.confirm(question)) run(() => publishYear(year, !published)) }}>
        {pending ? 'Saving…' : published ? 'Open the year again' : 'Publish year report cards'}
      </Button>
      <Message message={message} />
    </div>
  )
}
