'use client'
import { useEffect, useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { parseMark, type Mark, type MarkStatus } from '@/lib/exams'
import { useAction } from '@/lib/use-action'
import { cn } from '@/lib/utils'
import { saveMarks } from '../../../../../actions'
import type { SheetRow } from './page'

interface Entry { status: MarkStatus; text: string }
type Entries = Record<string, Entry>

const same = (a: Entry, b: Entry) => a.status === b.status && a.text.trim() === b.text.trim()
const blank = ({ status, text }: Entry) => status === 'Marked' && !text.trim()

export function MarksForm({ exam, section, subject, maximum, rows }: { exam: string; section: string; subject: string; maximum: number; rows: SheetRow[] }) {
  const [before, setBefore] = useState<Entries>(() => Object.fromEntries(rows.map(({ id, status, marks }) => [id, { status: status ?? 'Marked', text: marks === null ? '' : String(marks) }])))
  const [entries, setEntries] = useState(before)
  const { message, pending, run } = useAction()
  const changed = rows.filter(({ id }) => !same(entries[id], before[id]))
  const wrong = rows.filter(({ id }) => entries[id].status === 'Marked' && !blank(entries[id]) && parseMark(entries[id].text, maximum) === null)
  const left = rows.filter(({ id }) => blank(entries[id])).length
  const dirty = changed.length > 0

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      const marks: Record<string, Mark | null> = Object.fromEntries(changed.map(({ id }) => {
        const entry = entries[id]
        return [id, blank(entry) ? null : { status: entry.status, marks: entry.status === 'Marked' ? parseMark(entry.text, maximum) : null }]
      }))
      run(() => saveMarks(exam, section, subject, marks), () => setBefore(entries))
    }}>
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map(({ id, full_name, roll_no }) => {
          const entry = entries[id]
          const bad = wrong.some((row) => row.id === id)
          return (
            <li key={id} className="px-3 py-2 sm:px-4">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 gap-2">
                  <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">{roll_no}</span>
                  <span className="min-w-0 leading-snug font-semibold break-words">{full_name}</span>
                </span>
                <span className="flex shrink-0 gap-2">
                  {entry.status === 'Marked' && (
                    <Input data-mark inputMode="decimal" autoComplete="off" maxLength={7} aria-label={`Marks of ${full_name}`} aria-invalid={bad} aria-describedby={bad ? `${id}-wrong` : undefined} disabled={pending} value={entry.text} className="w-18 text-right tabular-nums"
                      onChange={(event) => setEntries({ ...entries, [id]: { ...entry, text: event.target.value } })}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return
                        // Enter goes down the list, as on paper, instead of saving halfway.
                        event.preventDefault()
                        const boxes = [...event.currentTarget.form!.querySelectorAll<HTMLInputElement>('[data-mark]')]
                        const next = boxes[boxes.indexOf(event.currentTarget) + 1]
                        next?.focus()
                        next?.select()
                      }} />
                  )}
                  <Select aria-label={`${full_name} sat the paper`} disabled={pending} value={entry.status} className={cn('w-26 px-2', entry.status === 'Absent' && 'font-semibold text-closed')} onChange={(event) => setEntries({ ...entries, [id]: { status: event.target.value as MarkStatus, text: '' } })}>
                    <option value="Marked">Marks</option>
                    <option value="Absent">Absent</option>
                    <option value="Exempt">Exempt</option>
                  </Select>
                </span>
              </div>
              {bad && <p id={`${id}-wrong`} className="text-right text-destructive">Enter 0 to {maximum}</p>}
            </li>
          )
        })}
      </ul>
      <div className="sticky bottom-0 -mx-4 mt-6 space-y-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <Message message={dirty && !message?.failed ? null : message} />
        <div className="flex items-center justify-between gap-4">
          <p>{wrong.length ? <span className="text-destructive">{wrong.length === 1 ? '1 mark needs correcting' : `${wrong.length} marks need correcting`}</span> : left ? `${left} of ${rows.length} left` : 'Everyone has a mark'}</p>
          <Button disabled={pending || !dirty || wrong.length > 0}>{pending ? 'Saving…' : 'Save marks'}</Button>
        </div>
      </div>
    </form>
  )
}
