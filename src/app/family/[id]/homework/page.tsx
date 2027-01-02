import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { address, readPage, type Query } from '@/lib/paging'
import { cn } from '@/lib/utils'
import { getChild } from '../../data'
import { getChildHomework, HomeworkList } from '../../homework-list'

export const metadata: Metadata = { title: 'Homework' }
const PAGE = 20

export default async function ChildHomework({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [child, query] = [await getChild((await params).id), await searchParams]
  const past = query.show === 'past'
  const page = readPage(query)
  const { rows, count } = await getChildHomework(child, { past, page, size: PAGE })
  const base = `/family/${child.id}/homework`
  const tab = 'rounded-md px-4 py-2 font-semibold'
  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Homework</h1>
        <nav aria-label="Which homework" className="flex rounded-lg border bg-card p-1">
          <Link href={base} aria-current={past ? undefined : 'page'} className={cn(tab, !past && 'bg-primary text-primary-foreground')}>Current</Link>
          <Link href={`${base}?show=past`} aria-current={past ? 'page' : undefined} className={cn(tab, past && 'bg-primary text-primary-foreground')}>Past</Link>
        </nav>
      </div>
      {rows.length ? <HomeworkList rows={rows} /> : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{past ? 'No past homework.' : 'Nothing is due.'}</p>}
      <Pager page={page} size={PAGE} total={count} href={(to) => address(base, { show: past ? 'past' : '', page: to })} />
    </main>
  )
}
