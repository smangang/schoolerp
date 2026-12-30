'use client'
import { Pause, Play } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { cn } from '@/lib/utils'

/** Latest notices moving past in one line. Stands still, and scrolls by hand, for people who prefer less motion. */
export function NoticeTicker({ items }: { items: { slug: string; title: string }[] }) {
  const [paused, setPaused] = useState(false)
  return (
    <section aria-label="Latest notices" className="bg-signal text-signal-foreground">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play notices' : 'Pause notices'} className="grid size-11 shrink-0 place-items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring motion-reduce:hidden [&_svg]:size-5">
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
        </button>
        <div className="group min-w-0 flex-1 overflow-hidden motion-reduce:overflow-x-auto">
          <ul className={cn(
            'flex w-max min-w-full gap-12 py-2.5 font-semibold whitespace-nowrap motion-safe:animate-ticker group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]',
            paused && '[animation-play-state:paused]',
          )}>
            {items.map(({ slug, title }) => (
              <li key={slug}><Link href={`/notices/${slug}`} className="underline-offset-4 hover:underline">{title}</Link></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
