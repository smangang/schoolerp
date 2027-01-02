import type { Metadata } from 'next'
import Link from 'next/link'
import { ModeSwitch } from '@/components/mode-switch'
import { getSession } from '@/lib/session'
import { getSiteInfo } from '@/lib/site'
import { getTimings } from '@/lib/timing-data'
import { publicHours } from '@/lib/timings'

export async function generateMetadata(): Promise<Metadata> {
  const { school_name } = await getSiteInfo()
  return { title: { default: school_name, template: `%s | ${school_name}` } }
}

const LINKS = [
  { href: '/notices', label: 'Notices' },
  { href: '/events', label: 'Events' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/admissions', label: 'Admissions' },
]

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [site, session, timings] = await Promise.all([getSiteInfo(), getSession(), getTimings()])
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-card">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
          <Link href="/" className="mr-auto py-2 font-bold text-primary [font-stretch:112%]">{site.school_name}</Link>
          <ul className="order-last flex w-full flex-wrap gap-x-5 sm:order-none sm:w-auto sm:gap-x-6">
            {LINKS.map(({ href, label }) => (
              <li key={href}><Link href={href} className="block py-2 hover:underline hover:underline-offset-4">{label}</Link></li>
            ))}
          </ul>
          <ModeSwitch className="text-primary" />
          <Link href={session ? '/portal' : '/login'} className="py-2 font-semibold text-primary underline underline-offset-4">
            {session ? 'Open portal' : 'Sign in'}
          </Link>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="bg-bar text-bar-foreground">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <p className="text-xl font-bold [font-stretch:115%]">{site.school_name}</p>
          <address className="mt-2 space-y-1 not-italic">
            {site.contact_address && <p className="whitespace-pre-line">{site.contact_address}</p>}
            {site.contact_phone && <p><a href={`tel:${site.contact_phone.replace(/[^\d+]/g, '')}`} className="underline underline-offset-4">{site.contact_phone}</a></p>}
            {site.contact_email && <p><a href={`mailto:${site.contact_email}`} className="break-all underline underline-offset-4">{site.contact_email}</a></p>}
          </address>
          {timings.length > 0 && <div className="mt-4"><p className="font-semibold">School timings</p>{publicHours(timings).map((line) => <p key={line}>{line}</p>)}</div>}
        </div>
      </footer>
    </div>
  )
}
