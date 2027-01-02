'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { money, sum } from '@/lib/fees'
import { matches, slicePage } from '@/lib/paging'
import { useAction } from '@/lib/use-action'
import { sendReminders } from './actions'

export interface Debtor { id: string; full_name: string; class_id: string; class_name: string; amount: number; since: string; last: string | null; lastFailed: boolean; blocked: string | null }

const PAGE = 50

export function ReminderForm({ students, classes, ready }: { students: Debtor[]; classes: { id: string; name: string }[]; ready: boolean }) {
  const { message, pending, run } = useAction()
  const [place, setPlace] = useState('')
  const [search, setSearch] = useState('')
  const [asked, setAsked] = useState(1)
  const [skipped, setSkipped] = useState<string[]>([])
  const shown = students.filter(({ class_id, full_name }) => (!place || class_id === place) && matches(search, full_name))
  const { rows, page } = slicePage(shown, asked, PAGE)
  const open = shown.filter(({ blocked }) => !blocked)
  const chosen = open.filter(({ id }) => !skipped.includes(id))
  const count = chosen.length === 1 ? '1 reminder' : `${chosen.length} reminders`

  return (
    <form className="space-y-5" onSubmit={(event) => {
      event.preventDefault()
      if (window.confirm(`Send ${count} by WhatsApp? Meta charges the school for each message.`)) run(() => sendReminders(chosen.map(({ id }) => id)))
    }}>
      <div className="flex flex-wrap items-center gap-4">
        {students.length > PAGE && <div className="min-w-48 flex-1"><Input type="search" aria-label="Search by name" placeholder="Name" value={search} maxLength={100} onChange={(event) => { setSearch(event.target.value); setAsked(1) }}
          // Enter would send the reminders.
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} /></div>}
        <Select aria-label="Class" value={place} onChange={(event) => { setPlace(event.target.value); setAsked(1) }} className="w-56">
          <option value="">All classes</option>
          {classes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </Select>
        {ready && open.length > 0 && (
          <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={() => setSkipped(chosen.length ? [...new Set([...skipped, ...open.map(({ id }) => id)])] : skipped.filter((id) => !open.some((row) => row.id === id)))}>
            {chosen.length ? 'Untick all' : 'Tick all'}
          </Button>
        )}
      </div>
      <p>{shown.length === 1 ? '1 student' : `${shown.length} students`} with <strong>{money(sum(shown.map(({ amount }) => amount)))}</strong> overdue</p>
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map((row) => (
          <li key={row.id} className="flex items-start gap-4 px-4 py-3">
            {ready && <input id={row.id} type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" disabled={pending || Boolean(row.blocked)} checked={!row.blocked && !skipped.includes(row.id)} onChange={(event) => setSkipped(event.target.checked ? skipped.filter((id) => id !== row.id) : [...skipped, row.id])} />}
            <div className="flex min-w-0 grow flex-col gap-x-4 sm:flex-row sm:justify-between">
              <div className="min-w-0 break-words">
                <label htmlFor={row.id} className="font-semibold">{row.full_name}</label> <span className="text-muted-foreground">{row.class_name}</span>
                {row.last && <p className={row.lastFailed ? 'text-destructive' : 'text-muted-foreground'}>{row.last}</p>}
                {row.blocked && <p className="text-wait">{row.blocked}</p>}
              </div>
              <div className="shrink-0 sm:text-right"><Link href={`/fees/student/${row.id}`} aria-label={`Fee account of ${row.full_name}`} className="font-semibold text-primary underline underline-offset-4">{money(row.amount)}</Link><p className="text-muted-foreground">since {row.since}</p></div>
            </div>
          </li>
        ))}
      </ul>
      <Pager page={page} size={PAGE} total={shown.length} turn={setAsked} />
      {ready && shown.length > PAGE && <p className="text-muted-foreground">Ticks on the other pages count too.</p>}
      <Message message={message} />
      {ready && <Button disabled={pending || !chosen.length}>{pending ? 'Sending…' : chosen.length ? `Send ${count}` : 'Nobody is ticked'}</Button>}
    </form>
  )
}
