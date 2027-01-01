'use client'
import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { currentLink, type MenuItem } from '@/lib/staff-menu'
import { cn } from '@/lib/utils'

const tab = (current: boolean) => cn('block border-b-4 py-2 outline-none hover:border-bar-foreground/50 focus-visible:border-signal', current ? 'border-bar-foreground font-bold' : 'border-transparent')

export function StaffNav({ menu }: { menu: MenuItem[] }) {
  const path = usePathname()
  const nav = useRef<HTMLElement>(null)
  // Bound to the page it was opened on, so going to another page closes it.
  const [opened, setOpened] = useState<{ label: string; path: string } | null>(null)
  const open = opened?.path === path ? opened.label : null
  const current = currentLink(menu, path)

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!nav.current?.contains(event.target as Node)) setOpened(null) }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      nav.current?.querySelector<HTMLElement>('[aria-expanded=true]')?.focus()
      setOpened(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])

  return (
    <nav ref={nav} aria-label="Portal" className="relative mx-auto max-w-5xl px-4 sm:px-6">
      {/* Close together on small screens, where the admin’s eight items take two lines instead of three. */}
      <ul className="flex flex-wrap gap-x-2.5 sm:gap-x-4 lg:gap-x-7">
        {menu.map((item, index) => {
          if (!('links' in item)) return <li key={item.label}><Link href={item.href} aria-current={item.href === current ? 'page' : undefined} className={tab(item.href === current)}>{item.label}</Link></li>
          const { label, links } = item, expanded = open === label, id = `menu-${label.toLowerCase()}`
          return (
            // On a narrow screen the list is as wide as the bar and opens below all of it, so it never leaves the screen.
            <li key={label} className="md:relative" onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpened(null) }}>
              <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setOpened(expanded ? null : { label, path })} className={cn(tab(links.some(({ href }) => href === current)), 'flex items-center gap-0.5 sm:gap-1', expanded && 'border-signal')}>
                {label}<ChevronDown aria-hidden className={cn('size-3.5 transition-transform sm:size-4 motion-reduce:transition-none', expanded && 'rotate-180')} />
              </button>
              <ul id={id} hidden={!expanded} className={cn('absolute inset-x-4 top-full z-50 rounded-b-lg border bg-card py-2 text-foreground shadow-lg md:inset-x-auto md:w-64', index >= menu.length - 2 && menu.length > 6 ? 'md:right-0' : 'md:-left-4')}>
                {links.map(({ href, label }) => (
                  <li key={href}>
                    <Link href={href} aria-current={href === current ? 'page' : undefined} onClick={() => setOpened(null)} className={cn('block border-l-4 px-4 py-2 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:underline', href === current ? 'border-primary font-bold text-primary' : 'border-transparent')}>{label}</Link>
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
