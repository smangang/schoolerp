import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { formatDateTime } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { describeMessage, type MessageState } from '@/lib/whatsapp'
import { describeProgress, showNumber } from '@/lib/whatsapp-lists'
import { StopNotice } from '../../notice-form'

export const metadata: Metadata = { title: 'Notice' }

interface Detail { id: string; list_name: string; words: string; created_at: string; sender: string | null; messages: (MessageState & { names: string; number: string })[] }

export default async function NoticePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const { data, error } = await (await createClient()).rpc('notice_detail', { notice: id })
  if (error) throw new Error(`Reading a notice failed: ${error.message}`)
  if (!data) notFound()
  const { list_name, words, created_at, sender, messages } = data as Detail
  const many = (status: MessageState['status']) => messages.filter((one) => one.status === status).length, waiting = many('Queued')
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/messages" className="text-primary underline underline-offset-4">WhatsApp lists</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">Notice to: {list_name}</h1>
      <p className="text-muted-foreground">{formatDateTime(created_at)}, {sender ?? 'someone who left'}</p>
      <p className="my-6 border-l-4 border-input bg-card px-4 py-3 break-words">{words}</p>
      <p className="mb-4 font-semibold">{describeProgress({ people: messages.length, waiting, sent: many('Sent'), failed: many('Failed'), read: messages.filter(({ delivery }) => delivery === 'read').length })}</p>
      {waiting > 0 && <p className="mb-4 text-muted-foreground">Messages go out within a few minutes, between 7 am and 8 pm. Reload the page to see how far they are.</p>}
      <StopNotice id={id} waiting={waiting} />
      <ul className="mt-6 divide-y rounded-lg border bg-card">
        {messages.map((one) => (
          <li key={one.number} className="px-4 py-3 break-words">
            <p className="flex flex-wrap justify-between gap-x-6"><span className="min-w-0 font-semibold">{one.names}</span><span className="text-muted-foreground tabular-nums">{showNumber(one.number)}</span></p>
            <p className={one.status === 'Failed' ? 'text-destructive' : one.status === 'Queued' ? 'text-wait' : 'text-muted-foreground'}>{describeMessage(one)}</p>
          </li>
        ))}
      </ul>
    </main>
  )
}
