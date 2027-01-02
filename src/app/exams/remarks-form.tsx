'use client'
import { useEffect, useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { MAX_REMARK } from '@/lib/exams'
import { useAction, type ActionOutcome } from '@/lib/use-action'

interface Row { id: string; full_name: string; roll_no: number | null; remark: string; score: string; activities?: Record<string, string> }
type Grades = Record<string, Record<string, string>>

/** One remark for each student, for the report card of an exam or of a year, and grades for activities if there are any. `save` gets only what changed. */
export function RemarksForm({ save, rows, areas = [], scale = [] }: { save: (remarks: Record<string, string>, activities: Grades) => Promise<ActionOutcome>; rows: Row[]; areas?: string[]; scale?: string[] }) {
  const { message, pending, run } = useAction()
  const [before, setBefore] = useState(() => ({
    remarks: Object.fromEntries(rows.map(({ id, remark }) => [id, remark])) as Record<string, string>,
    grades: Object.fromEntries(rows.map(({ id, activities }) => [id, activities ?? {}])) as Grades,
  }))
  const [remarks, setRemarks] = useState(before.remarks)
  const [grades, setGrades] = useState(before.grades)
  const changed = Object.fromEntries(Object.entries(remarks).filter(([id, text]) => text !== (before.remarks[id] ?? '')))
  const regraded = Object.fromEntries(Object.entries(grades).flatMap(([id, mine]) => {
    const fresh = Object.entries(mine).filter(([area, grade]) => grade !== (before.grades[id]?.[area] ?? ''))
    return fresh.length ? [[id, Object.fromEntries(fresh)]] : []
  }))
  const dirty = Object.keys(changed).length + Object.keys(regraded).length > 0

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      run(() => save(changed, regraded), () => setBefore({ remarks, grades }))
    }}>
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map(({ id, full_name, roll_no, score }) => (
          <li key={id} className="px-4 py-3">
            <label htmlFor={id} className="mb-1.5 flex flex-wrap justify-between gap-x-6">
              <span className="min-w-0 font-semibold break-words">{roll_no && <span className="mr-2 font-normal text-muted-foreground tabular-nums">{roll_no}</span>}{full_name}</span>
              <span className="text-muted-foreground">{score}</span>
            </label>
            <Textarea id={id} rows={areas.length ? 2 : 3} maxLength={MAX_REMARK} disabled={pending} value={remarks[id] ?? ''} onChange={(event) => setRemarks({ ...remarks, [id]: event.target.value })} />
            {areas.length > 0 && (
              <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {areas.map((area, i) => (
                  <label key={area} htmlFor={`${id}-${i}`} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words">{area}</span>
                    <Select id={`${id}-${i}`} disabled={pending} value={scale.includes(grades[id]?.[area]) ? grades[id][area] : ''} onChange={(event) => setGrades({ ...grades, [id]: { ...grades[id], [area]: event.target.value } })} className="w-24 shrink-0">
                      <option value="">–</option>
                      {scale.map((grade) => <option key={grade}>{grade}</option>)}
                    </Select>
                  </label>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 -mx-4 mt-6 space-y-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <Message message={dirty && !message?.failed ? null : message} />
        <div className="flex items-center justify-between gap-4">
          <p>{rows.filter(({ id }) => remarks[id]?.trim()).length} of {rows.length} written{areas.length > 0 && `, ${rows.filter(({ id }) => areas.every((area) => scale.includes(grades[id]?.[area]))).length} graded`}</p>
          <Button disabled={pending || !dirty}>{pending ? 'Saving…' : areas.length ? 'Save remarks and grades' : 'Save remarks'}</Button>
        </div>
      </div>
    </form>
  )
}
