'use client'
import { ChevronDown, ChevronUp } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { FinishButton } from '@/app/admin/setup/setup-buttons'
import { setupSteps, setupSummary, type SetupFacts } from '@/lib/setup'
import { cn } from '@/lib/utils'
import { SetupBar, StepIcon } from './setup-progress'

const KEY = 'setup-checklist'
const PAGE = '/admin/setup'
/** From this width on, the open list stands beside the page. On a smaller screen it would cover buttons. */
const WIDE = 1680

let listeners: (() => void)[] = []
const subscribe = (listener: () => void) => { listeners.push(listener); return () => { listeners = listeners.filter((one) => one !== listener) } }
/** Open on a wide screen until the person chooses, and then as they left it. */
function isOpen(): boolean {
  let choice: string | null = null
  try { choice = localStorage.getItem(KEY) } catch { /* Storage can be turned off. */ }
  return choice ? choice === 'open' : innerWidth >= WIDE
}
function choose(open: boolean) {
  try { localStorage.setItem(KEY, open ? 'open' : 'closed') } catch { /* Then it opens again on the next page. */ }
  for (const listener of listeners) listener()
}

/** The checklist of a new school, over every screen of the super admin until the setup is finished. */
export function SetupFloat({ facts: loaded }: { facts: SetupFacts }) {
  const path = usePathname()
  const open = useSyncExternalStore(subscribe, isOpen, () => false)
  // Not every save brings new facts from the server, so they are asked for with each page. Newer ones from the server win.
  const [asked, setAsked] = useState<{ after: SetupFacts; facts: SetupFacts } | null>(null)
  const facts = asked?.after === loaded ? asked.facts : loaded
  useEffect(() => {
    const stop = new AbortController()
    fetch(`${PAGE}/progress`, { signal: stop.signal, cache: 'no-store' }).then((response) => (response.ok ? response.json() : null))
      .then((facts: SetupFacts | null) => { if (facts?.skipped) setAsked({ after: loaded, facts }) }).catch(() => { /* The last known state stays. */ })
    return () => stop.abort()
  }, [path, loaded])
  // The page itself shows the same list.
  if (path === PAGE || facts.finished_at) return null
  const steps = setupSteps(facts), { settled, total, next } = setupSummary(steps)
  return (
    <>
      {/* Room to scroll the end of a page out from under it. The list itself stands above the save bars at the bottom of some pages. */}
      <div aria-hidden className="h-32 print:hidden" />
      <aside aria-label="Setup checklist" className="fixed right-3 bottom-20 z-40 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-primary bg-card shadow-lg sm:right-5 print:hidden">
        <button type="button" aria-expanded={open} aria-controls="setup-steps" onClick={() => choose(!open)} className="flex w-full items-center justify-between gap-3 bg-primary px-4 py-2.5 text-left font-bold text-primary-foreground outline-none focus-visible:underline">
          <span className="min-w-0">{next ? 'Set up your school' : 'Setup is complete'}{next && !open && <span className="block truncate font-normal">Next: {next.title}</span>}</span>
          <span className="flex shrink-0 items-center gap-2 font-normal tabular-nums">{settled} of {total}{open ? <ChevronDown aria-hidden className="size-5" /> : <ChevronUp aria-hidden className="size-5" />}</span>
        </button>
        <div id="setup-steps" hidden={!open} className="p-4">
          <SetupBar settled={settled} total={total} />
          <ol className="-mx-2 mt-3 max-h-[45vh] overflow-y-auto">
            {steps.map(({ key, title, href, state }) => (
              <li key={key}>
                <Link href={href} onClick={() => { if (innerWidth < WIDE) choose(false) }} aria-current={key === next?.key ? 'step' : undefined} className={cn('flex items-center gap-3 rounded-md px-2 py-1 outline-none hover:bg-muted focus-visible:bg-muted', state !== 'open' && 'text-muted-foreground', key === next?.key && 'font-bold text-primary')}>
                  <StepIcon state={state} />{title}
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-3 border-t pt-3">
            {next ? <Link href={PAGE} className="text-primary underline underline-offset-4">See what is missing</Link> : <FinishButton />}
          </div>
        </div>
      </aside>
    </>
  )
}
