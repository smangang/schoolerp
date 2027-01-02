'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { nextPeriod, type PeriodTime } from '@/lib/timetable'
import { MAX_TIMINGS, MONTHS, planOf, planPeriods, type Timing } from '@/lib/timings'
import { useAction } from '@/lib/use-action'
import { saveTimings } from './actions'

type Row = Timing & { key: number }

/** All sets on one page and saved together, because they share the number of periods. */
export function TimingsForm({ initial, saved, current }: { initial: Timing[]; saved: boolean; current?: string }) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((timing, key) => ({ ...timing, key })))
  const [changed, setChanged] = useState(false)
  const { message, pending, run } = useAction()
  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])
  const update = (next: Row[]) => { setRows(next); setChanged(true) }
  const change = (key: number, part: Partial<Timing>) => update(rows.map((row) => (row.key === key ? { ...row, ...part } : row)))

  const count = rows[0].periods.length
  const longer = rows.map(({ periods }) => nextPeriod(periods))
  const addPeriod = () => update(rows.map((row, i) => {
    const next = longer[i]!
    return { ...row, periods: [...row.periods, next], day_end: next.end > row.day_end ? next.end : row.day_end }
  }))
  // The school day ends with the last period, unless it went on after it.
  const removePeriod = () => update(rows.map((row) => {
    const periods = row.periods.slice(0, -1)
    return { ...row, periods, day_end: row.day_end === row.periods.at(-1)!.end ? periods.at(-1)!.end : row.day_end }
  }))

  return (
    <form className="space-y-6" onSubmit={(event) => {
      event.preventDefault()
      run(() => saveTimings(rows), () => setChanged(false))
    }}>
      <div className="grid items-start gap-6 md:grid-cols-2">
        {rows.map((row) => (
          <TimingCard key={row.key} row={row} current={saved && row.name === current} change={(part) => change(row.key, part)}
            remove={rows.length > 1 ? () => update(rows.filter(({ key }) => key !== row.key)) : undefined} />
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={longer.includes(null)} onClick={addPeriod}>Add period {count + 1}</Button>
        {count > 1 && <Button type="button" variant="outline" onClick={removePeriod}>Remove period {count}</Button>}
        {rows.length < MAX_TIMINGS && (
          <Button type="button" variant="outline" onClick={() => update([...rows, { ...rows[0], key: Math.max(...rows.map(({ key }) => key)) + 1, name: '' }])}>Add another set of timings</Button>
        )}
      </div>
      <p className="text-muted-foreground">Every set has the same number of periods, so the lessons of a timetable are entered only once. A gap between two periods is a break.</p>
      <Message message={message} />
      <div className="flex flex-wrap items-center gap-5">
        <Button disabled={pending}>{pending ? 'Saving…' : 'Save timings'}</Button>
        {saved && <Link href="/timetable" className="text-primary underline underline-offset-4">Go to the timetables</Link>}
      </div>
    </form>
  )
}

function TimingCard({ row, current, change, remove }: { row: Row; current: boolean; change: (part: Partial<Timing>) => void; remove?: () => void }) {
  const id = (name: string) => `${name}-${row.key}`, called = row.name.trim() || 'New set'
  const period = (at: number, part: Partial<PeriodTime>) => change({ periods: row.periods.map((one, i) => (i === at ? { ...one, ...part } : one)) })
  return (
    <section aria-label={called} className="space-y-5 rounded-lg border bg-card p-5">
      <div className="flex min-h-7 items-baseline justify-between gap-4">
        <h2 className="min-w-0 text-xl font-bold break-words">{called}{current && <span className="font-normal text-open">, used now</span>}</h2>
        {remove && <button type="button" onClick={remove} className="shrink-0 text-destructive underline underline-offset-4">Remove</button>}
      </div>
      <Field id={id('name')} label="Name"><Input id={id('name')} value={row.name} onChange={(event) => change({ name: event.target.value })} maxLength={40} autoComplete="off" required /></Field>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Used every year from</legend>
        <div className="grid grid-cols-[6rem_1fr] gap-3">
          <Select aria-label={`${called}, day`} value={row.from_day} onChange={(event) => change({ from_day: Number(event.target.value) })}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select>
          <Select aria-label={`${called}, month`} value={row.from_month} onChange={(event) => change({ from_month: Number(event.target.value) })}>{MONTHS.map((month, i) => <option key={month} value={i + 1}>{month}</option>)}</Select>
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field id={id('start')} label="School starts"><Input id={id('start')} type="time" value={row.day_start} onChange={(event) => change({ day_start: event.target.value })} required /></Field>
        <Field id={id('end')} label="School ends"><Input id={id('end')} type="time" value={row.day_end} onChange={(event) => change({ day_end: event.target.value })} required /></Field>
      </div>
      <FillPeriods id={id('fill')} row={row} change={change} />
      <ol className="divide-y border-y">
        {row.periods.map(({ start, end }, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="w-20 shrink-0 font-semibold max-sm:w-full">Period {i + 1}</span>
            <Input type="time" className="min-w-0 flex-1" aria-label={`${called}, period ${i + 1} starts`} value={start} onChange={(event) => period(i, { start: event.target.value })} required />
            <span>to</span>
            <Input type="time" className="min-w-0 flex-1" aria-label={`${called}, period ${i + 1} ends`} value={end} onChange={(event) => period(i, { end: event.target.value })} required />
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Works out all periods of a set, so that moving the school day does not mean typing every time again. */
function FillPeriods({ id, row, change }: { id: string; row: Row; change: (part: Partial<Timing>) => void }) {
  const [plan, setPlan] = useState(() => planOf(row.periods))
  const [failed, setFailed] = useState(false)
  const number = (key: 'length' | 'breakLength', label: string, least: number) => (
    <Field id={`${id}-${key}`} label={label}><Input id={`${id}-${key}`} type="number" inputMode="numeric" min={least} max={240} value={Number.isNaN(plan[key]) ? '' : plan[key]} onChange={(event) => setPlan({ ...plan, [key]: event.target.valueAsNumber })} /></Field>
  )
  const fill = () => {
    const periods = planPeriods(plan, row.periods.length)
    setFailed(!periods)
    if (!periods) return
    // Assembly before the first period, and what follows the last one, keep their length only when typed again.
    const end = periods.at(-1)!.end
    change({ periods, day_start: row.day_start > periods[0].start || row.day_start === row.periods[0].start ? periods[0].start : row.day_start, day_end: row.day_end < end || row.day_end === row.periods.at(-1)!.end ? end : row.day_end })
  }
  return (
    <details className="rounded-md border px-4 py-3">
      <summary className="cursor-pointer font-semibold">Work out the periods for me</summary>
      <div className="mt-4 space-y-4">
        <div className="grid grid-cols-2 items-end gap-3">
          <Field id={`${id}-start`} label="Period 1 starts"><Input id={`${id}-start`} type="time" value={plan.start} onChange={(event) => setPlan({ ...plan, start: event.target.value })} /></Field>
          {number('length', 'Minutes each', 1)}
          <Field id={`${id}-after`} label="Break after">
            <Select id={`${id}-after`} value={plan.breakAfter} onChange={(event) => setPlan({ ...plan, breakAfter: Number(event.target.value) })}>
              <option value={0}>No break</option>
              {row.periods.slice(1).map((_, i) => <option key={i} value={i + 1}>Period {i + 1}</option>)}
            </Select>
          </Field>
          {number('breakLength', 'Break minutes', 0)}
        </div>
        {failed && <p role="alert" className="text-destructive">These periods do not fit in a day. Check the start and the minutes.</p>}
        <Button type="button" variant="outline" onClick={fill}>Fill in the periods</Button>
      </div>
    </details>
  )
}
