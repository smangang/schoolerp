'use client'
import { useEffect, useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { ATTENDANCE_LABEL, ATTENDANCE_STATUSES, describeCounts, type AttendanceStatus } from '@/lib/attendance'
import { formatDate } from '@/lib/dates'
import { useAction } from '@/lib/use-action'
import { cn } from '@/lib/utils'
import { clearRegister, saveRegister } from '../actions'
import type { SheetRow } from './page'

type Marks = Record<string, AttendanceStatus>
const CHOSEN: Record<AttendanceStatus, string> = {
  Present: 'has-checked:bg-open has-checked:text-on-status',
  Absent: 'has-checked:bg-closed has-checked:text-on-status',
  Late: 'has-checked:bg-wait has-checked:text-on-status',
  Excused: 'has-checked:bg-primary has-checked:text-primary-foreground',
}

export function Register({ section, name, day, rows, saved, editable, canClear }: {
  section: string
  name: string
  day: string
  rows: SheetRow[]
  saved: boolean
  editable: boolean
  canClear: boolean
}) {
  // A new register starts with everyone present. In a saved one, somebody without a mark
  // joined later, and guessing would put them in school on days before they came.
  const [before, setBefore] = useState<Marks>(() => Object.fromEntries(rows.flatMap(({ id, status }) => {
    const mark = status ?? (saved || !editable ? null : 'Present')
    return mark ? [[id, mark]] : []
  })))
  const [marks, setMarks] = useState(before)
  const { message, pending, run } = useAction()
  const changed = rows.some(({ id }) => marks[id] !== before[id])

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const counts = Object.fromEntries(ATTENDANCE_STATUSES.map((status) => [status, rows.filter(({ id }) => marks[id] === status).length])) as Record<AttendanceStatus, number>
  const unmarked = rows.filter(({ id }) => !marks[id]).length

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      run(() => saveRegister(section, day, marks), () => setBefore(marks))
    }}>
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map(({ id, full_name, roll_no }) => (
          <li key={id} className="flex items-center justify-between gap-3 py-2 pr-2 pl-3 sm:px-4">
            <span className="flex min-w-0 gap-2">
              <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">{roll_no}</span>
              <span className="min-w-0 leading-snug font-semibold break-words">{full_name}</span>
            </span>
            {editable ? (
              <span role="radiogroup" aria-label={full_name} className="flex shrink-0 overflow-hidden rounded-md border border-input">
                {ATTENDANCE_STATUSES.map((status) => (
                  <label key={status} className={cn('grid h-11 min-w-10 cursor-pointer place-items-center border-l border-input px-2 font-semibold first:border-l-0 has-focus-visible:underline has-focus-visible:decoration-2 has-focus-visible:underline-offset-4 sm:px-3', CHOSEN[status])}>
                    <input type="radio" name={id} value={status} checked={marks[id] === status} disabled={pending} aria-label={ATTENDANCE_LABEL[status].label} onChange={() => setMarks({ ...marks, [id]: status })} className="sr-only" />
                    <span aria-hidden className="sm:hidden">{ATTENDANCE_LABEL[status].short}</span>
                    <span aria-hidden className="hidden sm:inline">{ATTENDANCE_LABEL[status].label}</span>
                  </label>
                ))}
              </span>
            ) : (
              <span className={cn('shrink-0 py-2 font-semibold', marks[id] === 'Absent' && 'text-closed', marks[id] === 'Late' && 'text-wait', !marks[id] && 'font-normal text-muted-foreground')}>
                {marks[id] ? ATTENDANCE_LABEL[marks[id]].label : 'Not marked'}
              </span>
            )}
          </li>
        ))}
      </ul>
      {canClear && saved && (
        <button type="button" disabled={pending} className="mt-4 text-destructive underline underline-offset-4" onClick={() => {
          if (window.confirm(`Clear the register of ${name} for ${formatDate(day)}? Every mark for that day is removed.`)) run(() => clearRegister(section, day), () => {
            const everyone: Marks = Object.fromEntries(rows.map(({ id }) => [id, 'Present']))
            setBefore(everyone)
            setMarks(everyone)
          })
        }}>Clear this register</button>
      )}
      <div className="sticky bottom-0 -mx-4 mt-6 space-y-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <Message message={changed && !message?.failed ? null : message} />
        <div className="flex items-center justify-between gap-4">
          <p>{describeCounts(counts)}{unmarked > 0 && `, ${unmarked} not marked`}</p>
          {editable && <Button disabled={pending || (saved && !changed)}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Save register'}</Button>}
        </div>
      </div>
    </form>
  )
}
