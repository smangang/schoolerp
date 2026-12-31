'use client'
import { useEffect, useState, useTransition } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Slip, SlipResult } from './actions'

export const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`)
export interface SlipPlace { section: { id: string; name: string }; school: string; address: string }

/** Runs what makes accounts, and shows and prints the slips it returns. */
export function useSlips({ section, school, address }: SlipPlace) {
  const [slips, setSlips] = useState<Slip[]>([])
  const [printed, setPrinted] = useState(true)
  const [site, setSite] = useState(address)
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [pending, startTransition] = useTransition()

  // The passwords exist only on this page, so the browser asks before closing it.
  useEffect(() => {
    if (printed) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [printed])

  const run = (action: () => Promise<SlipResult>) => {
    setMessage(null)
    startTransition(async () => {
      const result = await action().catch((): SlipResult => ({ error: 'The school server did not answer. Reload the page. If accounts were made, use “New slips”.' }))
      // In a transition, so the slips appear together with the refreshed page, not before it.
      startTransition(() => {
        if (result.error) return setMessage({ text: result.error, failed: true })
        const made = result.slips ?? [], failed = result.failed ?? []
        // Slips still waiting to be printed stay, except where a newer password replaced them.
        const all = [...slips.filter((old) => !printed && !made.some(({ login }) => login === old.login)), ...made]
        setSlips(all)
        setPrinted(all.length === 0)
        const parts = [
          made.length && `${count(made.length, 'slip is', 'slips are')} ready to print.`,
          result.joined && `${count(result.joined, 'student was', 'students were')} added to an account their family already has.`,
          failed.length && `It did not work for ${failed.join(', ')}. Try again.`,
        ]
        setMessage({ text: parts.filter(Boolean).join(' ') || 'Nothing was left to do.', failed: failed.length > 0 })
      })
    })
  }

  const panel = (
    <>
      <Message message={message} />
      {slips.length > 0 && (
        <section aria-labelledby="slips" className="space-y-4 rounded-lg border bg-card p-5">
          <h2 id="slips" className="text-xl font-bold">{count(slips.length, 'slip', 'slips')} for {section.name}</h2>
          <p>Print them now. The passwords are shown only on this page and are gone when you leave it.</p>
          <Field id="site" label="Web address to print" hint="Where families open the portal at home. Left empty, the slips have a line to write it on."><Input id="site" value={site} onChange={(event) => setSite(event.target.value)} maxLength={80} autoCapitalize="none" spellCheck={false} aria-describedby="site-hint" /></Field>
          <Button type="button" onClick={() => { window.print(); setPrinted(true) }}>Print slips</Button>
        </section>
      )}
    </>
  )
  const sheet = slips.length > 0 && (
    <ul aria-label="Slips" className="mt-8 grid pt-px pl-px sm:grid-cols-2 print:mt-0 print:grid-cols-2">
      {slips.map((slip) => (
        <li key={slip.login} className="-mt-px -ml-px min-w-0 break-inside-avoid border border-dashed border-input bg-card p-5 leading-snug print:min-h-[54mm] print:bg-transparent print:px-[5mm] print:py-[4mm] print:text-[10.5pt]">
          <p className="flex justify-between gap-4 font-bold"><span className="min-w-0 break-words">{school}</span><span className="shrink-0">{section.name}</span></p>
          <p className="break-words">For {slip.person}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
            <dt>Open</dt><dd className={site.trim() ? 'font-bold break-all' : 'border-b border-input'}>{site.trim()}</dd>
            <dt>{slip.kind}</dt><dd className="font-bold break-all tabular-nums">{slip.login}</dd>
            <dt>Password</dt><dd data-testid="password" className="text-lg leading-snug font-bold tracking-wide whitespace-nowrap print:text-[13pt]">{slip.password}</dd>
          </dl>
          <p className="mt-3">Choose Sign in, then your own password. Keep this slip private until then.</p>
        </li>
      ))}
    </ul>
  )
  return { run, pending, panel, sheet }
}

/** For parents or students who never used the slip they were given. */
export function Waiting({ have, waiting, who, pending, onRemake }: { have: string; waiting: number; who: [string, string]; pending: boolean; onRemake: () => void }) {
  return (
    <section aria-labelledby="have" className="space-y-3">
      <h2 id="have" className="text-xl font-bold">{have}</h2>
      {waiting > 0 ? (
        <>
          <p>{count(waiting, `${who[0]} has`, `${who[1]} have`)} not signed in yet. If their slips are lost, make new ones. The old slips then stop working.</p>
          <Button type="button" variant="outline" disabled={pending} onClick={() => {
            if (window.confirm(`Replace the passwords of ${count(waiting, ...who)} who have not signed in? Slips you already gave them stop working.`)) onRemake()
          }}>New slips</Button>
        </>
      ) : <p>All of them have signed in.</p>}
    </section>
  )
}
