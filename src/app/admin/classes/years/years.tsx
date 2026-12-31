'use client'
import Link from 'next/link'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAction } from '@/lib/use-action'
import { deleteYear, makeCurrentYear, saveYear } from '../actions'

export interface Year { id: string; name: string; start_date: string; end_date: string; is_current: boolean }

export function Years({ years, suggested }: { years: Year[]; suggested: { start: string; end: string } }) {
  const { message, pending, run } = useAction()
  const current = years.find((year) => year.is_current)
  const save = (id: string | null) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run(() => saveYear(id, form))
  }
  return (
    <div className="max-w-2xl space-y-8">
      <Message message={message} />
      {years.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card">
          {years.map((year) => (
            <li key={JSON.stringify(year)} className="px-5 py-4">
              <h2 className="text-xl font-bold">{year.name}{year.is_current && <span className="font-normal text-open"> (current)</span>}</h2>
              <form aria-label={year.name} className="mt-3 space-y-4" onSubmit={save(year.id)}>
                <Dates id={year.id} start={year.start_date} end={year.end_date} />
                <div className="flex flex-wrap gap-3">
                  <Button size="sm" variant="outline" disabled={pending}>Save dates</Button>
                  {!year.is_current && (
                    <>
                      {/* A later year starts together with the new classes, so nobody is billed for the old one. */}
                      {current && year.start_date > current.start_date
                        ? <Link href="/admin/classes/next" className={buttonVariants({ size: 'sm' })}>Move students and start this year</Link>
                        : <Button size="sm" type="button" disabled={pending} onClick={() => { if (window.confirm(`Make ${year.name} the current school year?`)) run(() => makeCurrentYear(year.id)) }}>Make current</Button>}
                      <Button size="sm" type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => { if (window.confirm(`Delete ${year.name}?`)) run(() => deleteYear(year.id)) }}>Delete</Button>
                    </>
                  )}
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form key={suggested.start} aria-label="New school year" className="space-y-4" onSubmit={save(null)}>
        <h2 className="text-xl font-bold">{years.length ? 'Add the next school year' : 'Set the school year'}</h2>
        <Dates id="new" start={suggested.start} end={suggested.end} />
        <Button disabled={pending}>Add school year</Button>
      </form>
    </div>
  )
}

function Dates({ id, start, end }: { id: string; start: string; end: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${id}-start`} label="First day"><Input id={`${id}-start`} name="start_date" type="date" defaultValue={start} required /></Field>
      <Field id={`${id}-end`} label="Last day"><Input id={`${id}-end`} name="end_date" type="date" defaultValue={end} required /></Field>
    </div>
  )
}
