import Link from 'next/link'
import { pageNumbers } from '@/lib/paging'
import { cn } from '@/lib/utils'

interface Props {
  page: number
  /** Rows on a full page, and rows on all pages together. */
  size: number
  total: number
  /** What is turned over, where a screen has more than one list. */
  label?: string
  className?: string
}

const box = 'flex h-11 min-w-11 items-center justify-center rounded-md border px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/40'

/** Turns the pages of a long list. Nothing is shown while one page is enough. Give `href` for addresses, or `turn` inside a form that must keep what was typed. */
export function Pager({ page, size, total, label = 'Pages', className, href, turn }: Props & ({ href: (page: number) => string; turn?: never } | { turn: (page: number) => void; href?: never })) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (pages === 1 && page === 1) return null
  const go = (to: number, text: string, name?: string, current = false) => {
    const look = cn(box, current ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-input bg-card hover:bg-muted')
    return href
      ? <Link href={href(to)} aria-label={name} aria-current={current ? 'page' : undefined} className={look}>{text}</Link>
      : <button type="button" onClick={() => turn(to)} aria-label={name} aria-current={current ? 'page' : undefined} className={look}>{text}</button>
  }
  return (
    <nav aria-label={label} className={cn('mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 print:hidden', className)}>
      <p className="text-muted-foreground tabular-nums">{page > pages ? 'There is no such page.' : `${(page - 1) * size + 1} to ${Math.min(page * size, total)} of ${total}`}</p>
      <ul className="flex flex-wrap items-center gap-1.5">
        {page > 1 && <li>{go(Math.min(page - 1, pages), 'Previous', 'Previous page')}</li>}
        {pageNumbers(page, pages).map((number, i) => (
          <li key={number ?? `gap ${i}`} className="hidden tabular-nums sm:block">
            {number ? go(number, String(number), `Page ${number}`, number === page) : <span aria-hidden className="px-1">…</span>}
          </li>
        ))}
        {page < pages && <li>{go(page + 1, 'Next', 'Next page')}</li>}
      </ul>
    </nav>
  )
}
