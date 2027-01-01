'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { fillTemplate } from '@/lib/whatsapp'
import { MOST_WORDS } from '@/lib/whatsapp-lists'
import { sendNotice, stopNotice } from './actions'

export function NoticeForm({ list, name, numbers, school }: { list: string; name: string; numbers: number; school: string }) {
  const { message, pending, run } = useAction()
  const [id] = useState(randomId)
  const [text, setText] = useState('')
  const count = numbers === 1 ? '1 message' : `${numbers} messages`
  return (
    <form className="space-y-4 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      if (window.confirm(`Send ${count} to: ${name}? Meta charges the school for each message.`)) run(() => sendNotice(id, list, text))
    }}>
      <Field id="notice" label="Notice" hint={`${text.trim().length} of ${MOST_WORDS} letters. WhatsApp shows it without line breaks.`}>
        <Textarea id="notice" value={text} onChange={(event) => setText(event.target.value)} rows={5} maxLength={MOST_WORDS} aria-describedby="notice-hint" required />
      </Field>
      {text.trim() && <div><p className="font-semibold">This is what arrives</p><p className="mt-1 border-l-4 border-input bg-background px-4 py-3 break-words">{fillTemplate('notice', [school, text])}</p></div>}
      <p className="text-muted-foreground">It goes out between 7 am and 8 pm. A new WhatsApp account reaches 250 different people in 24 hours, and what is left over after 3 days is not sent.</p>
      <Message message={message} />
      <Button disabled={pending || !text.trim()}>{pending ? 'Sending…' : `Send ${count}`}</Button>
    </form>
  )
}

export function StopNotice({ id, waiting }: { id: string; waiting: number }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      {waiting > 0 && <Button variant="destructive" disabled={pending} onClick={() => { if (window.confirm('Stop the messages that have not gone out yet? Those already sent cannot be taken back.')) run(() => stopNotice(id)) }}>Stop the {waiting} waiting</Button>}
      <Message message={message} />
    </div>
  )
}
