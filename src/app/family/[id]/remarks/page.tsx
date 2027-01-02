import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { formatDate } from '@/lib/dates'
import { address, readPage, slicePage, type Query } from '@/lib/paging'
import { getChild, getRemarks } from '../../data'

export const metadata: Metadata = { title: 'Teachers’ remarks' }

const PAGE = 20

export default async function ChildRemarks({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const child = await getChild((await params).id)
  const remarks = await getRemarks(child.id)
  const { rows, page } = slicePage(remarks, readPage(await searchParams), PAGE)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/family/${child.id}`} className="text-primary underline underline-offset-4">Overview</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Teachers’ remarks</h1>
      {remarks.length ? (
        <ul className="space-y-4">
          {rows.map(({ id, body, author, created_at }) => (
            <li key={id} className="rounded-lg border bg-card px-5 py-4">
              <p className="break-words whitespace-pre-line">{body}</p>
              <p className="mt-2 text-muted-foreground">{author}, {formatDate(created_at)}</p>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No remarks yet.</p>}
      <Pager page={page} size={PAGE} total={remarks.length} href={(to) => address(`/family/${child.id}/remarks`, { page: to })} />
    </main>
  )
}
