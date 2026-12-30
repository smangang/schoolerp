import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Photo } from '@/components/photo'
import { assetUrl, isSection, SECTIONS } from '@/lib/cms'
import { formatDate } from '@/lib/dates'
import { getPublished } from '@/lib/site'

type Props = { params: Promise<{ section: string; slug: string }> }

async function load({ params }: Props) {
  const { section, slug } = await params
  if (!isSection(section)) return null
  const item = await getPublished(SECTIONS[section].type, slug)
  return item && { section, item }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props))?.item.title }
}

export default async function ItemPage(props: Props) {
  const found = await load(props)
  if (!found) notFound()
  const { section, item } = found
  return (
    <article className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Link href={`/${section}`} className="text-primary underline underline-offset-4">All {SECTIONS[section].title.toLowerCase()}</Link>
      <h1 className="mt-4 max-w-3xl text-4xl leading-tight font-bold">{item.title}</h1>
      <p className="mt-2 text-muted-foreground">{formatDate(item.event_date ?? item.published_at!)}</p>
      {item.body && <p className="mt-6 max-w-prose text-lg whitespace-pre-line">{item.body}</p>}
      {item.media_paths.length > 0 && (
        <ul className="mt-8 columns-1 gap-3 sm:columns-2 lg:columns-3">
          {item.media_paths.map((path, i) => (
            <li key={path} className="mb-3 break-inside-avoid">
              <a href={assetUrl(path)} target="_blank" rel="noreferrer">
                <Photo path={path} alt={`${item.title}, photo ${i + 1} of ${item.media_paths.length}`} className="w-full" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
