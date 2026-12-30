import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Photo } from '@/components/photo'
import { buttonVariants } from '@/components/ui/button'
import { today } from '@/lib/dates'
import { getSiteInfo, listPublished } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import { DateBlock } from './date-block'
import { NoticeTicker } from './notice-ticker'

export default async function Home() {
  const { data: needsSetup } = await (await createClient()).rpc('needs_setup')
  if (needsSetup) redirect('/setup')

  const [site, notices, events, albums, [banner]] = await Promise.all([
    getSiteInfo(),
    listPublished('Notice', 5),
    listPublished('Event', 30),
    listPublished('Gallery', 4),
    listPublished('Banner', 1),
  ])
  const now = today()
  const upcoming = events.filter((event) => event.event_date && event.event_date >= now).reverse().slice(0, 4)
  const bannerPhoto = banner?.media_paths[0]
  const photos = albums.filter((album) => album.media_paths.length)

  return (
    <>
      <section className="bg-muted">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[3fr_2fr]">
          {/* The board over the school gate: enamel, a painted border, name, then address. */}
          <div className={bannerPhoto ? 'rounded-2xl bg-primary p-2.5' : 'rounded-2xl bg-primary p-2.5 lg:col-span-2'}>
            <div className="flex h-full flex-col justify-between gap-10 rounded-xl border-2 border-primary-foreground px-5 py-8 text-primary-foreground sm:px-9 sm:py-10">
              <h1 className="text-4xl leading-[1.05] font-extrabold break-words [font-stretch:125%] sm:text-6xl">{site.school_name}</h1>
              <div className="flex flex-wrap items-end justify-between gap-6">
                {(site.contact_address || site.contact_phone) && (
                  <div className="text-lg font-medium">
                    {site.contact_address && <p className="whitespace-pre-line">{site.contact_address}</p>}
                    {site.contact_phone && <p>Phone: {site.contact_phone}</p>}
                  </div>
                )}
                {site.admissions_open && (
                  <Link href="/admissions" className={buttonVariants({ variant: 'signal' })}>Apply for admission</Link>
                )}
              </div>
            </div>
          </div>
          {bannerPhoto && (
            <figure className="flex flex-col overflow-hidden rounded-2xl bg-card">
              <Photo path={bannerPhoto} alt="" eager className="aspect-[4/3] w-full flex-1 object-cover lg:aspect-auto lg:h-0 lg:min-h-72" />
              <figcaption className="px-5 py-3">
                <p className="font-bold">{banner.title}</p>
                {banner.body && <p className="text-muted-foreground">{banner.body}</p>}
              </figcaption>
            </figure>
          )}
        </div>
      </section>

      {notices.length > 0 && <NoticeTicker items={notices.map(({ slug, title }) => ({ slug, title }))} />}

      <div className="mx-auto max-w-6xl space-y-16 px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-x-16 gap-y-12 md:grid-cols-2">
          <section aria-labelledby="notices">
            <SectionHead id="notices" title="Notices" href={notices.length ? '/notices' : undefined} link="All notices" />
            {notices.length ? (
              <ul className="divide-y border-y">
                {notices.map((notice) => (
                  <li key={notice.id} className="flex gap-4 py-3">
                    <DateBlock date={notice.published_at!} />
                    <Link href={`/notices/${notice.slug}`} className="self-center font-semibold hover:underline hover:underline-offset-4">{notice.title}</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted-foreground">There are no notices right now.</p>}
          </section>
          <section aria-labelledby="events">
            <SectionHead id="events" title="Coming up" href={events.length ? '/events' : undefined} link="All events" />
            {upcoming.length ? (
              <ul className="divide-y border-y">
                {upcoming.map((event) => (
                  <li key={event.id} className="flex gap-4 py-3">
                    <DateBlock date={event.event_date!} />
                    <Link href={`/events/${event.slug}`} className="self-center font-semibold hover:underline hover:underline-offset-4">{event.title}</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted-foreground">No upcoming events have been announced.</p>}
          </section>
        </div>

        {site.principal_message && (
          <section aria-labelledby="principal" className="grid items-start gap-8 md:grid-cols-[16rem_1fr]">
            {site.principal_photo_path && (
              <Photo path={site.principal_photo_path} alt={site.principal_name ?? 'The principal'} className="aspect-[4/5] w-48 rounded-lg object-cover md:w-full" />
            )}
            <div className="max-w-prose">
              <h2 id="principal" className="text-2xl font-bold">A message from the principal</h2>
              <p className="mt-4 text-lg whitespace-pre-line">{site.principal_message}</p>
              {site.principal_name && <p className="mt-4 font-bold">{site.principal_name}</p>}
            </div>
          </section>
        )}

        {photos.length > 0 && (
          <section aria-labelledby="gallery">
            <SectionHead id="gallery" title="Life at school" href="/gallery" link="All photos" />
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {photos.map((album) => (
                <li key={album.id}>
                  <Link href={`/gallery/${album.slug}`} className="block">
                    <Photo path={album.media_paths[0]} alt="" className="aspect-square w-full object-cover" />
                    <span className="mt-2 block font-semibold">{album.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}

function SectionHead({ id, title, href, link }: { id: string; title: string; href?: string; link: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-2xl font-bold">{title}</h2>
      {href && <Link href={href} className="text-primary underline underline-offset-4">{link}</Link>}
    </div>
  )
}
