import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Photo } from '@/components/photo'
import { isSection, SECTIONS, type CmsItem } from '@/lib/cms'
import { today } from '@/lib/dates'
import { listPublished } from '@/lib/site'
import { DateBlock } from '../date-block'

type Props = { params: Promise<{ section: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params
  return isSection(section) ? { title: SECTIONS[section].title } : {}
}

export default async function SectionPage({ params }: Props) {
  const { section } = await params
  if (!isSection(section)) notFound()
  const { type, title, empty } = SECTIONS[section]
  const items = await listPublished(type, 100)

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="mb-8 text-4xl font-bold">{title}</h1>
      {!items.length && <p className="text-muted-foreground">{empty}</p>}
      {section === 'notices' && <ItemList section={section} items={items} />}
      {section === 'events' && <Events items={items} />}
      {section === 'gallery' && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3">
          {items.map((album) => (
            <li key={album.id}>
              <Link href={`/gallery/${album.slug}`} className="block">
                {album.media_paths[0] && <Photo path={album.media_paths[0]} alt="" className="aspect-[4/3] w-full object-cover" />}
                <span className="mt-2 block font-semibold">{album.title}</span>
                <span className="text-muted-foreground">{album.media_paths.length === 1 ? '1 photo' : `${album.media_paths.length} photos`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Events({ items }: { items: CmsItem[] }) {
  const now = today()
  const upcoming = items.filter((item) => item.event_date! >= now).reverse()
  const past = items.filter((item) => item.event_date! < now)
  return (
    <div className="space-y-12">
      {upcoming.length > 0 && <section><h2 className="mb-3 text-2xl font-bold">Coming up</h2><ItemList section="events" items={upcoming} /></section>}
      {past.length > 0 && <section><h2 className="mb-3 text-2xl font-bold">Past events</h2><ItemList section="events" items={past} /></section>}
    </div>
  )
}

function ItemList({ section, items }: { section: string; items: CmsItem[] }) {
  if (!items.length) return null
  return (
    <ul className="max-w-3xl divide-y border-y">
      {items.map((item) => (
        <li key={item.id} className="flex gap-5 py-4">
          <DateBlock date={item.event_date ?? item.published_at!} />
          <div className="min-w-0">
            <Link href={`/${section}/${item.slug}`} className="text-lg font-semibold hover:underline hover:underline-offset-4">{item.title}</Link>
            {item.body && <p className="line-clamp-2 text-muted-foreground">{item.body}</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}
