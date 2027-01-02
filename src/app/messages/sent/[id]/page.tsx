import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ListFilter } from '@/components/list-filter'
import { Pager } from '@/components/pager'
import { isUuid } from '@/lib/admission-form'
import { formatDateTime } from '@/lib/dates'
import { address, matches, one, readPage, searchOf, slicePage, type Query } from '@/lib/paging'
import { createClient } from '@/lib/supabase/server'
import { describeMessage, type MessageState } from '@/lib/whatsapp'
import { describeProgress, showNumber } from '@/lib/whatsapp-lists'
import { StopNotice } from '../../notice-form'

export const metadata: Metadata = { title: 'Notice' }

const PAGE = 50
const STATES: Record<string, { label: string; status: MessageState['status'] }> = { failed: { label: 'Not sent', status: 'Failed' }, waiting: { label: 'Waiting', status: 'Queued' }, sent: { label: 'Sent', status: 'Sent' } }

interface Detail { id: string; list_name: string; words: string; created_at: string; sender: string | null; messages: (MessageState & { names: string; number: string })[] }

export default async function NoticePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]), search = searchOf(query), state = Object.hasOwn(STATES, one(query, 'state')) ? one(query, 'state') : ''
  if (!isUuid(id)) notFound()
  const { data, error } = await (await createClient()).rpc('notice_detail', { notice: id })
  if (error) throw new Error(`Reading a notice failed: ${error.message}`)
  if (!data) notFound()
  const { list_name, words, created_at, sender, messages } = data as Detail
  const many = (status: MessageState['status']) => messages.filter((one) => one.status === status).length, waiting = many('Queued')
  const listed = messages.filter((row) => (!state || row.status === STATES[state].status) && matches(search, row.names, row.number)), { rows, page } = slicePage(listed, readPage(query), PAGE)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/messages" className="text-primary underline underline-offset-4">WhatsApp lists</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">Notice to: {list_name}</h1>
      <p className="text-muted-foreground">{formatDateTime(created_at)}, {sender ?? 'someone who left'}</p>
      <p className="my-6 border-l-4 border-input bg-card px-4 py-3 break-words">{words}</p>
      <p className="mb-4 font-semibold">{describeProgress({ people: messages.length, waiting, sent: many('Sent'), failed: many('Failed'), read: messages.filter(({ delivery }) => delivery === 'read').length })}</p>
      {waiting > 0 && <p className="mb-4 text-muted-foreground">Messages go out within a few minutes, between 7 am and 8 pm. Reload the page to see how far they are.</p>}
      <StopNotice id={id} waiting={waiting} />
      {(search || state || messages.length > PAGE) && <ListFilter path={`/messages/sent/${id}`} className="mt-6 mb-0" search={{ value: search, label: 'name or number' }} choices={[{ name: 'state', label: 'How it went', value: state, options: [['', 'Sent or not'], ...Object.entries(STATES).map(([value, { label }]) => [value, label] as const)] }]} />}
      {!rows.length && <p className="mt-6 rounded-lg border border-dashed border-input p-6 text-muted-foreground">No message matches.</p>}
      <ul id="messages" className={rows.length ? 'mt-6 divide-y rounded-lg border bg-card' : 'hidden'}>
        {rows.map((one) => (
          <li key={one.number} className="px-4 py-3 break-words">
            <p className="flex flex-wrap justify-between gap-x-6"><span className="min-w-0 font-semibold">{one.names}</span><span className="text-muted-foreground tabular-nums">{showNumber(one.number)}</span></p>
            <p className={one.status === 'Failed' ? 'text-destructive' : one.status === 'Queued' ? 'text-wait' : 'text-muted-foreground'}>{describeMessage(one)}</p>
          </li>
        ))}
      </ul>
      <Pager page={page} size={PAGE} total={listed.length} href={(to) => `${address(`/messages/sent/${id}`, { q: search, state, page: to })}#messages`} />
    </main>
  )
}
