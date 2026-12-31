'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { nextPeriod, type PeriodTime } from '@/lib/timetable'
import { useAction } from '@/lib/use-action'
import { savePeriods } from '../actions'

export function PeriodForm({ initial, saved }: { initial: PeriodTime[]; saved: boolean }) {
  const [periods, setPeriods] = useState(initial)
  const { message, pending, run } = useAction()
  const next = nextPeriod(periods)
  const change = (at: number, part: Partial<PeriodTime>) => setPeriods(periods.map((row, i) => (i === at ? { ...row, ...part } : row)))
  return (
    <form className="max-w-md space-y-5" onSubmit={(event) => {
      event.preventDefault()
      run(() => savePeriods(periods))
    }}>
      <ol className="divide-y rounded-lg border bg-card">
        {periods.map(({ start, end }, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-20 shrink-0 font-semibold">Period {i + 1}</span>
            <Input type="time" aria-label={`Period ${i + 1} starts`} value={start} onChange={(event) => change(i, { start: event.target.value })} required />
            <span>to</span>
            <Input type="time" aria-label={`Period ${i + 1} ends`} value={end} onChange={(event) => change(i, { end: event.target.value })} required />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={!next} onClick={() => next && setPeriods([...periods, next])}>Add a period</Button>
        {periods.length > 1 && <Button type="button" variant="outline" onClick={() => setPeriods(periods.slice(0, -1))}>Remove the last one</Button>}
      </div>
      <Message message={message} />
      <div className="flex flex-wrap items-center gap-5">
        <Button disabled={pending}>{pending ? 'Saving…' : 'Save period times'}</Button>
        {saved && <Link href="/timetable" className="text-primary underline underline-offset-4">Go to the timetables</Link>}
      </div>
    </form>
  )
}
