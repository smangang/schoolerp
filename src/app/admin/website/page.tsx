import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { buttonVariants } from '@/components/ui/button'
import { CMS_TYPES, type CmsItem } from '@/lib/cms'
import { formatDate } from '@/lib/dates'
import { address, readPage, span, type Query } from '@/lib/paging'
import { createClient } from '@/lib/supabase/server'
import { TYPE_LABELS } from './labels'

export const metadata: Metadata = { title: 'Website' }

const PAGE = 10

export default async function WebsitePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const at = Object.fromEntries(CMS_TYPES.map((type) => [type, readPage(query, type)]))
  const supabase = await createClient()
  const lists = await Promise.all(CMS_TYPES.map(async (type) => {
    const { data, error, count } = await supabase
      .from('cms_content')
      .select('id, title, is_public, published_at, event_date', { count: 'exact' })
      .eq('type', type)
      .order(type === 'Event' ? 'event_date' : 'created_at', { ascending: false }).order('id')
      .range(...span(at[type], PAGE))
    // PGRST103: a page after the last one.
    if (error && error.code !== 'PGRST103') throw new Error(`Reading website content failed: ${error.message}`)
    return { type, total: count ?? 0, items: (data ?? []) as Pick<CmsItem, 'id' | 'title' | 'is_public' | 'published_at' | 'event_date'>[] }
  }))
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Website</h1>
        <Link href="/admin/website/details" className={buttonVariants({ variant: 'outline' })}>Edit school details</Link>
      </div>
      <div className="space-y-12">
        {lists.map(({ type, total, items }) => (
          <section key={type} aria-labelledby={type}>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id={type} className="text-xl font-bold">{TYPE_LABELS[type].plural}</h2>
                <p className="text-muted-foreground">{TYPE_LABELS[type].hint}</p>
              </div>
              <Link href={`/admin/website/new?type=${type}`} className={buttonVariants({ size: 'sm' })}>{TYPE_LABELS[type].add}</Link>
            </div>
            {items.length > 0 && (
              <ul className="divide-y rounded-lg border bg-card">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link href={`/admin/website/${item.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3 hover:bg-muted">
                      <span className="font-semibold">{item.title}</span>
                      <span className={item.is_public ? 'text-muted-foreground' : 'font-semibold text-wait'}>
                        {item.is_public ? formatDate(item.event_date ?? item.published_at!) : 'Draft'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Pager label={`Pages of ${TYPE_LABELS[type].plural.toLowerCase()}`} page={at[type]} size={PAGE} total={total} href={(to) => `${address('/admin/website', Object.fromEntries(Object.entries({ ...at, [type]: to }).filter(([, page]) => page > 1)))}#${type}`} />
          </section>
        ))}
      </div>
    </main>
  )
}
