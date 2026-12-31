'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { billName, money, monthName, sum } from '@/lib/fees'
import { useAction } from '@/lib/use-action'
import { makeBills } from '../actions'
import type { BillGroup } from './page'

const keyOf = ({ title, frequency }: BillGroup) => `${frequency} ${title.toLowerCase()}`

export function BillsForm({ month, student, groups }: { month: string; student: string | null; groups: BillGroup[] }) {
  const { message, pending, run } = useAction()
  // A quarter or year that began earlier is usually paid already, so for everyone at once it has to be ticked on purpose.
  const [ticked, setTicked] = useState(() => groups.filter(({ starts }) => student || starts.startsWith(month)).map(keyOf))
  const chosen = groups.filter((group) => ticked.includes(keyOf(group)))
  return (
    <div className="max-w-2xl space-y-5">
      {groups.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {groups.map((group) => (
            <li key={keyOf(group)}>
              <label htmlFor={keyOf(group)} className="flex items-center gap-4 px-4 py-3 hover:bg-muted">
                <input id={keyOf(group)} type="checkbox" className="size-5 shrink-0 accent-primary" checked={ticked.includes(keyOf(group))} onChange={(event) => setTicked(event.target.checked ? [...ticked, keyOf(group)] : ticked.filter((key) => key !== keyOf(group)))} />
                <span className="min-w-0 grow">
                  <span className="block font-semibold break-words">{billName({ ...group, month_year: group.starts.slice(0, 7) })}</span>
                  {!group.starts.startsWith(month) && <span className="text-wait">Began in {monthName(group.starts)}. Tick it only if this is not paid yet.</span>}
                </span>
                <span className="shrink-0 text-right whitespace-nowrap">{!student && <span className="block">{group.students === 1 ? '1 student' : `${group.students} students`}</span>}<span className="font-semibold">{money(group.total)}</span></span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          Nothing to bill for {monthName(month)}. The bills are already made, or there are no <Link href="/fees/structure" className="text-primary underline underline-offset-4">fee amounts</Link> yet.
        </p>
      )}
      <Message message={message} />
      <div className="flex flex-wrap items-center gap-5">
        {groups.length > 0 && <Button disabled={pending || !chosen.length} onClick={() => run(() => makeBills(month, student, chosen.map(({ title, frequency }) => ({ title, frequency }))))}>{pending ? 'Making bills…' : `Make bills for ${money(sum(chosen.map(({ total }) => total)))}`}</Button>}
        {message && !message.failed && <Link href={student ? `/fees/student/${student}` : '/fees'} className="text-primary underline underline-offset-4">{student ? 'Open the fee account' : 'See who owes fees'}</Link>}
      </div>
    </div>
  )
}
