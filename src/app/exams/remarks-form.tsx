'use client'
import { useEffect, useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { MAX_REMARK } from '@/lib/exams'
import { useAction, type ActionOutcome } from '@/lib/use-action'

interface Row { id: string; full_name: string; roll_no: number | null; remark: string; score: string }

/** One remark for each student, for the report card of an exam or of a year. `save` gets only what changed. */
export function RemarksForm({ save, rows }: { save: (remarks: Record<string, string>) => Promise<ActionOutcome>; rows: Row[] }) {
  const { message, pending, run } = useAction()
  const [before, setBefore] = useState<Record<string, string>>(() => Object.fromEntries(rows.map(({ id, remark }) => [id, remark])))
  const [remarks, setRemarks] = useState(before)
  const changed = Object.fromEntries(Object.entries(remarks).filter(([id, text]) => text !== (before[id] ?? '')))
  const dirty = Object.keys(changed).length > 0

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      run(() => save(changed), () => setBefore(remarks))
    }}>
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map(({ id, full_name, roll_no, score }) => (
          <li key={id} className="px-4 py-3">
            <label htmlFor={id} className="mb-1.5 flex flex-wrap justify-between gap-x-6">
              <span className="min-w-0 font-semibold break-words">{roll_no && <span className="mr-2 font-normal text-muted-foreground tabular-nums">{roll_no}</span>}{full_name}</span>
              <span className="text-muted-foreground">{score}</span>
            </label>
            <Textarea id={id} rows={3} maxLength={MAX_REMARK} disabled={pending} value={remarks[id] ?? ''} onChange={(event) => setRemarks({ ...remarks, [id]: event.target.value })} />
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 -mx-4 mt-6 space-y-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <Message message={dirty && !message?.failed ? null : message} />
        <div className="flex items-center justify-between gap-4">
          <p>{rows.filter(({ id }) => remarks[id]?.trim()).length} of {rows.length} written</p>
          <Button disabled={pending || !dirty}>{pending ? 'Saving…' : 'Save remarks'}</Button>
        </div>
      </div>
    </form>
  )
}
