'use client'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_MARKS, type PaperInput } from '@/lib/exams'
import { useAction } from '@/lib/use-action'
import { cn } from '@/lib/utils'
import { savePapers } from '../../../actions'

export interface FormRow extends PaperInput { name: string; taken: boolean }

const FIELDS = [
  { key: 'max', label: 'Maximum marks', type: 'number' },
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'start', label: 'Starts', type: 'time' },
  { key: 'end', label: 'Ends', type: 'time' },
] as const

export function PapersForm({ exam, classId, from, to, rows: initial }: { exam: string; classId: string; from: string; to: string; rows: FormRow[] }) {
  const { message, pending, run } = useAction()
  const [rows, setRows] = useState(initial)
  const change = (at: number, more: Partial<FormRow>) => setRows(rows.map((row, i) => (i === at ? { ...row, ...more } : row)))
  const first = rows.find(({ taken, start }) => taken && start)
  const untimed = rows.some(({ taken, date, start }) => taken && date && !start)
  return (
    <form className="space-y-5" onSubmit={(event) => {
      event.preventDefault()
      run(() => savePapers(exam, classId, rows.filter(({ taken }) => taken).map(({ subject, max, date, start, end }) => ({ subject, max, date, start, end }))))
    }}>
      <p className="max-w-2xl text-muted-foreground">Untick a subject that has no paper in this exam. Papers with a date are printed on the admit cards.</p>
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map((row, i) => (
          <li key={row.subject} className="grid grid-cols-2 items-end gap-3 px-4 py-3 md:grid-cols-[1fr_8rem_11rem_9rem_9rem]">
            <label htmlFor={`take-${row.subject}`} className={cn('col-span-2 flex min-h-11 items-center gap-3 font-semibold break-words md:col-span-1', !row.taken && 'text-muted-foreground')}>
              <input id={`take-${row.subject}`} type="checkbox" className="size-5 shrink-0 accent-primary" checked={row.taken} onChange={(event) => change(i, { taken: event.target.checked })} />{row.name}
            </label>
            {row.taken && FIELDS.map(({ key, label, type }) => (
              <label key={key} htmlFor={`${key}-${row.subject}`}>
                <span className={cn('text-muted-foreground', i > 0 && 'md:sr-only')}>{label}</span>
                <Input id={`${key}-${row.subject}`} aria-label={`${label}, ${row.name}`} type={type} value={row[key]} required={key === 'max'} onChange={(event) => change(i, { [key]: event.target.value })}
                  {...(key === 'max' ? { min: 1, max: MAX_MARKS, step: 'any' } : key === 'date' ? { min: from, max: to } : {})} />
              </label>
            ))}
          </li>
        ))}
      </ul>
      {first && untimed && (
        <Button type="button" variant="outline" onClick={() => setRows(rows.map((row) => (row.taken && row.date && !row.start ? { ...row, start: first.start, end: first.end } : row)))}>Use the times of {first.name} for the others</Button>
      )}
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save papers'}</Button>
    </form>
  )
}
