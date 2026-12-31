import type { Metadata } from 'next'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { getChild } from '../../data'
import { getChildHomework, HomeworkList } from '../../homework-list'

export const metadata: Metadata = { title: 'Homework' }
const PAGE = 20

export default async function ChildHomework({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [child, query] = [await getChild((await params).id), await searchParams]
  const past = query.show === 'past'
  const page = typeof query.page === 'string' && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1
  const { rows, count } = await getChildHomework(child, { past, page, size: PAGE })
  const base = `/family/${child.id}/homework`
  const href = (to: number) => `${base}?${past ? 'show=past&' : ''}page=${to}`
  const tab = 'rounded-md px-4 py-2 font-semibold'
  const link = 'text-primary underline underline-offset-4'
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
      {(count > PAGE || page > 1) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between">
          {page > 1 ? <Link href={href(page - 1)} className={link}>Previous page</Link> : <span />}
          {count > page * PAGE && <Link href={href(page + 1)} className={link}>Next page</Link>}
        </nav>
      )}
    </main>
  )
}
