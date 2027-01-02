import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { formatDateTime } from '@/lib/dates'
import { address, readPage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { describeProgress, type ListSize, type Progress } from '@/lib/whatsapp-lists'
import { SetupNote } from './setup-note'

export const metadata: Metadata = { title: 'WhatsApp lists' }

const PAGE = 20

interface Notice extends Progress { id: string; list_name: string; words: string; created_at: string; sender: string | null }

export default async function ListsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const page = readPage(await searchParams)
  const supabase = await createClient()
  const [lists, notices, session] = await Promise.all([supabase.rpc('whatsapp_lists'), supabase.rpc('notice_page', { skip: (page - 1) * PAGE, take: PAGE }), getSession()])
  const error = lists.error ?? notices.error
  if (error) throw new Error(`Reading the WhatsApp lists failed: ${error.message}`)
  const { ready, online, lists: all } = lists.data as { ready: boolean; online: boolean; lists: ListSize[] }, { total, notices: sent } = notices.data as { total: number; notices: Notice[] }
  const groups = [{ title: 'Groups', rows: all.filter(({ key }) => !key.includes('-')) }, { title: 'Classes', rows: all.filter(({ key }) => key.includes('-')) }]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">WhatsApp lists</h1>
      <p className="mb-6 text-muted-foreground">Open a list to send it a notice or to save it as phone contacts. The lists follow the student and staff records by themselves.</p>
      <SetupNote ready={ready} online={online} admin={session?.role === 'super_admin'} />
      <div className="grid items-start gap-x-10 gap-y-8 md:grid-cols-2">
        {groups.map(({ title, rows }) => (
          <section key={title} aria-labelledby={title}>
            <h2 id={title} className="mb-3 text-xl font-bold">{title}</h2>
            {rows.length ? (
              <ul className="divide-y rounded-lg border bg-card">
                {rows.map(({ key, name, people, numbers }) => (
                  <li key={key}>
                    <Link href={`/messages/${key}`} className="flex flex-wrap justify-between gap-x-6 px-4 py-3 hover:bg-muted">
                      <span className="font-semibold break-words">{name}</span>
                      <span className={people && !numbers ? 'text-wait' : 'text-muted-foreground'}>{people ? `${people} ${title === 'Classes' || key === 'families' ? (people === 1 ? 'student' : 'students') : people === 1 ? 'person' : 'people'}, ${numbers} ${numbers === 1 ? 'number' : 'numbers'}` : 'Nobody yet'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No classes yet.</p>}
          </section>
        ))}
      </div>
      <section aria-labelledby="sent" className="mt-12">
        <h2 id="sent" className="mb-3 text-xl font-bold">Notices sent</h2>
        {sent.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {sent.map((notice) => (
              <li key={notice.id}>
                <Link href={`/messages/sent/${notice.id}`} className="block px-4 py-3 hover:bg-muted">
                  <span className="flex flex-wrap justify-between gap-x-6"><span className="font-semibold">{notice.list_name}</span><span className={notice.failed || notice.waiting ? 'text-wait' : 'text-open'}>{describeProgress(notice)}</span></span>
                  <span className="line-clamp-2 break-words">{notice.words}</span>
                  <span className="text-muted-foreground">{formatDateTime(notice.created_at)}, {notice.sender ?? 'someone who left'}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{total ? 'No notices on this page.' : 'Notices sent from the portal are listed here.'}</p>}
        <Pager label="Pages of notices" page={page} size={PAGE} total={total} href={(to) => `${address('/messages', { page: to })}#sent`} />
      </section>
    </main>
  )
}
