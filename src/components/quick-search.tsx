'use client'
import { Search, X } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { findPages, group, SHORTEST, type HitGroup, type SearchPage } from '@/lib/quick-search'
import { cn } from '@/lib/utils'

/** Long enough that a name typed at a normal speed is asked for once or twice, and not with every letter. */
const PAUSE_MS = 200
const OPTION = 'a[data-hit]'

/** The search box of the office, over whichever page is open. */
export function QuickSearch({ pages }: { pages: SearchPage[] }) {
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [answer, setAnswer] = useState<{ text: string; groups: HitGroup[]; problem?: string } | null>(null)
  // Enter was pressed before the results were here.
  const goFirst = useRef(false)
  const text = typed.trim(), asked = text.length >= SHORTEST, ready = answer?.text === text

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      if (!dialog.current?.open) dialog.current?.showModal()
      input.current?.focus()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  useEffect(() => {
    goFirst.current = false
    if (!asked) return
    const stop = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/search?q=${encodeURIComponent(text)}`, { signal: stop.signal, cache: 'no-store' })
        // Without a sign-in the answer is the sign-in page.
        if (response.redirected || response.status === 403) return setAnswer({ text, groups: [], problem: 'You are signed out. Reload the page and sign in again.' })
        if (!response.ok) throw new Error(String(response.status))
        setAnswer({ text, groups: await response.json() })
      } catch {
        if (!stop.signal.aborted) setAnswer({ text, groups: [], problem: 'The records could not be searched. Check the connection, then type again.' })
      }
    }, PAUSE_MS)
    return () => { clearTimeout(timer); stop.abort() }
  }, [text, asked])

  const first = () => dialog.current?.querySelector<HTMLElement>(OPTION)?.click()
  useEffect(() => {
    if (ready && goFirst.current) { goFirst.current = false; first() }
  }, [ready])

  const close = () => dialog.current?.close()
  const found = asked ? findPages(pages, text) : []
  // The last results stay while the next ones are on their way, so the list does not blink.
  const groups = asked ? [...(found.length ? [group('Pages', found)] : []), ...(answer?.groups ?? [])] : []
  const count = groups.reduce((all, { hits }) => all + hits.length, 0)

  const move = (event: React.KeyboardEvent) => {
    const links = [...dialog.current!.querySelectorAll<HTMLElement>(OPTION)], at = links.findIndex((link) => link.closest('li') === (event.target as HTMLElement).closest('li'))
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      // The first line is already marked while typing, so the first step down goes to the second.
      const next = event.key === 'ArrowDown' ? (at < 0 && links.length > 1 ? 1 : at + 1) : at - 1
      if (next < 0) input.current?.focus()
      else links[Math.min(next, links.length - 1)]?.focus()
    } else if (event.target !== input.current && (event.key === 'Backspace' || (event.key.length === 1 && event.key !== ' ')) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Typing on goes back into the box.
      input.current?.focus()
    }
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-keyshortcuts="Control+K" onClick={() => dialog.current?.showModal()} className="flex h-9 min-w-9 shrink-0 items-center justify-center gap-2 rounded-md outline-none hover:bg-current/15 focus-visible:ring-3 focus-visible:ring-current/40 md:border md:border-current/50 md:px-3">
        <Search aria-hidden className="size-5 md:size-4" /><span className="max-md:sr-only">Search</span><kbd aria-hidden className="ml-6 hidden font-sans text-sm opacity-80 md:inline">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search the portal"
        onClose={() => { setTyped(''); setAnswer(null) }}
        onClick={(event) => { if (event.target === dialog.current) close() }}
        onKeyDown={move}
        className="mx-auto mt-0 max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-card text-foreground shadow-lg backdrop:bg-black/50 open:flex sm:mt-[8vh] sm:max-h-[80vh] sm:rounded-lg sm:border"
      >
        <form role="search" onSubmit={(event) => { event.preventDefault(); if (ready) first(); else goFirst.current = asked }} className="flex shrink-0 items-center gap-3 border-b px-4">
          <Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <input ref={input} autoFocus type="text" inputMode="search" enterKeyHint="go" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={100} value={typed} onChange={(event) => setTyped(event.target.value)} aria-label="Search" placeholder="Name, phone or number" className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground" />
          <button type="button" onClick={close} className="-mr-2 grid size-9 shrink-0 place-items-center rounded-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"><X aria-hidden className="size-5" /><span className="sr-only">Close</span></button>
        </form>
        <p role="status" className="sr-only">{asked && ready && !answer?.problem ? (count === 1 ? '1 result' : `${count} results`) : ''}</p>
        <div className="overflow-y-auto overscroll-contain py-2" aria-busy={asked && !ready}>
          {!asked && <p className="px-4 py-3 text-muted-foreground">Find students, parents, staff, fee receipts, expenses, applications, certificates, classes, exams and pages. Try a name, a phone number, an admission number or a receipt number such as R00012.</p>}
          {asked && answer?.problem && <p role="alert" className="mx-4 my-2 border-l-4 border-wait bg-background px-4 py-3">{answer.problem}</p>}
          {groups.map(({ name, hits, cut }, groupIndex) => (
            <section key={name} aria-label={name} className="pb-2">
              <h2 className="px-4 pt-2 pb-1 font-bold text-muted-foreground">{name}</h2>
              <ul>
                {hits.map(({ title, detail, side, href, more }, index) => (
                  <li key={`${href} ${title} ${index}`} className={cn('flex items-center gap-x-4 border-l-4 border-transparent pr-4 focus-within:border-primary focus-within:bg-muted hover:bg-muted', !groupIndex && !index && '[dialog:has(input:focus)_&]:border-primary [dialog:has(input:focus)_&]:bg-muted')}>
                    <Link href={href} prefetch={false} data-hit onClick={close} className="flex min-w-0 flex-1 items-baseline justify-between gap-x-4 py-2 pl-3 outline-none focus-visible:underline">
                      <span className="min-w-0"><span className="block font-semibold break-words">{title}</span>{detail && <span className="block break-words text-muted-foreground">{detail}</span>}</span>
                      {side && <span className="shrink-0 text-right tabular-nums">{side}</span>}
                    </Link>
                    {more?.map((link) => <Link key={link.href} href={link.href} prefetch={false} onClick={close} className="shrink-0 py-2 text-primary underline underline-offset-4 max-sm:max-w-20">{link.label}</Link>)}
                  </li>
                ))}
              </ul>
              {cut && <p className="px-4 pt-1 text-muted-foreground">There are more. Type more to narrow them down.</p>}
            </section>
          ))}
          {asked && !ready && !count && <p className="px-4 py-3 text-muted-foreground">Searching…</p>}
          {asked && ready && !count && !answer?.problem && <p className="px-4 py-3">Nothing found for “{text}”. Try part of the name, or the number without spaces.</p>}
        </div>
      </dialog>
    </>
  )
}
