'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export function StaffNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname()
  return (
    <nav aria-label="Portal" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 px-4 sm:px-6">
      {[...links, { href: '/', label: 'View website' }].map(({ href, label }) => {
        const current = href !== '/' && (path === href || path.startsWith(`${href}/`))
        return (
          <Link key={href} href={href} aria-current={current ? 'page' : undefined} className={cn('border-b-4 py-2 outline-none hover:border-primary-foreground/50 focus-visible:border-signal', current ? 'border-primary-foreground font-bold' : 'border-transparent')}>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
