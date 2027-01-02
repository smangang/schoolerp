import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { clock } from '@/lib/exams'
import { isOver } from '@/lib/meetings'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { classNames, MEETING, type Meeting } from './data'

export const metadata: Metadata = { title: 'Parent-teacher meetings' }
const PAGE = 20

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [session, supabase, query] = await Promise.all([getSession(), createClient(), searchParams])
  const admin = session?.role === 'super_admin'
  const { data, error } = await supabase.from('meetings').select(MEETING).order('held_on', { ascending: false }).order('starts').order('id').returns<Meeting[]>()
  if (error) throw new Error(`Reading meetings failed: ${error.message}`)
  const now = today()
  const past = data.filter(({ held_on }) => isOver(held_on, now)), { rows, page } = slicePage(past, readPage(query), PAGE)
  const lists = [
    { title: 'Coming', rows: data.filter(({ held_on }) => !isOver(held_on, now)).reverse() },
    { title: 'Past', rows },
  ].filter(({ rows }) => rows.length)
  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Parent-teacher meetings</h1>
        {admin && <Link href="/meetings/new" className={buttonVariants()}>Add a meeting</Link>}
      </div>
      {lists.map(({ title, rows }) => (
        <section key={title} className="mb-8">
          <h2 className="mb-3 text-xl font-bold">{title}</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/meetings/${row.id}`} className="block px-5 py-4 hover:bg-muted">
                  <span className="block text-lg font-semibold break-words">{row.title}</span>
                  <span className="block">{formatDate(row.held_on)}, {clock(row.starts)} to {clock(row.ends)}</span>
                  <span className="block text-muted-foreground">{classNames(row)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Pager label="Pages of past meetings" page={page} size={PAGE} total={past.length} href={(to) => address('/meetings', { page: to })} />
      {!data.length && <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{admin ? 'No meetings yet. Add a day, and the parents of the chosen classes can book times with each teacher.' : 'No meetings yet. The super admin sets the day.'}</p>}
    </main>
  )
}
