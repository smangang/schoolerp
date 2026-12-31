'use client'
import { useEffect, useMemo, useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { busyMap, clash, copyDay, DAYS, reassign, sameLesson, sameWeek, shortTime, slot, withBreaks, type Lesson, type NamedLesson, type Period, type Taken, type Week } from '@/lib/timetable'
import { useAction } from '@/lib/use-action'
import { cn } from '@/lib/utils'
import { saveTimetable } from '../../actions'

interface Subject { id: string; name: string; teacher_id: string | null }
interface Teacher { id: string; name: string }
const ERASE = 'erase'

export function Builder({ section, periods, lessons, subjects, teachers, taken }: {
  section: string
  periods: Period[]
  lessons: NamedLesson[]
  subjects: Subject[]
  teachers: Teacher[]
  taken: Taken[]
}) {
  const [before, setBefore] = useState<Week>(() => Object.fromEntries(lessons.map(({ day, period, subject_id, teacher_id, room }) => [slot(day, period), { subject_id, teacher_id, room }])))
  const [week, setWeek] = useState(before)
  const [chosen, setChosen] = useState(subjects[0].id)
  // The teacher and room last used for each subject here, or the subject's own teacher.
  const [plans, setPlans] = useState<Record<string, { teacher_id: string; room: string }>>(() => Object.fromEntries(subjects.map((subject) => {
    const used = lessons.find((lesson) => lesson.subject_id === subject.id)
    const teacher = [used?.teacher_id, subject.teacher_id].find((id) => teachers.some((person) => person.id === id))
    return [subject.id, { teacher_id: teacher ?? '', room: used?.room ?? '' }]
  })))
  const [note, setNote] = useState<string | null>(null)
  const [copyFrom, setCopyFrom] = useState(1)
  const { message, pending, run } = useAction()

  const busy = useMemo(() => busyMap(taken), [taken])
  const names = useMemo(() => new Map([...lessons.map(({ teacher_id, teacher }) => [teacher_id, teacher] as const), ...teachers.map(({ id, name }) => [id, name] as const)]), [lessons, teachers])
  const here = new Set(teachers.map(({ id }) => id))
  const subject = subjects.find(({ id }) => id === chosen)
  const plan = subject && plans[subject.id]
  const brush: Lesson | null = subject && plan?.teacher_id ? { subject_id: subject.id, teacher_id: plan.teacher_id, room: plan.room.trim() || null } : null
  const count = (id: string) => Object.values(week).filter((lesson) => lesson.subject_id === id).length
  const different = brush ? Object.values(week).filter((lesson) => lesson.subject_id === brush.subject_id && !sameLesson(lesson, brush)).length : 0
  const changed = !sameWeek(before, week)

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const skippedNote = (skipped: number) => (skipped ? `${skipped === 1 ? '1 period was' : `${skipped} periods were`} left as before, because the teacher or room is busy then.` : null)
  const describeClash = (found: NonNullable<ReturnType<typeof clash>>, lesson: Lesson) =>
    `${found.what === 'teacher' ? names.get(lesson.teacher_id) : lesson.room} is busy with ${found.section} then.`

  function tap(at: string) {
    setNote(null)
    const next = { ...week }
    if (chosen === ERASE || (brush && sameLesson(week[at], brush))) delete next[at]
    else if (!brush) return setNote('Choose the teacher first.')
    else {
      const found = clash(busy, at, brush)
      if (found) return setNote(describeClash(found, brush))
      next[at] = brush
    }
    setWeek(next)
  }
  const setPlan = (change: Partial<{ teacher_id: string; room: string }>) => setPlans({ ...plans, [chosen]: { ...plans[chosen], ...change } })

  return (
    <div>
      <fieldset className="mb-5">
        <legend className="mb-1 text-xl font-bold">Choose a subject, then tap its periods</legend>
        <p className="mb-3 text-muted-foreground">Tap again to clear a period.</p>
        <div className="flex flex-wrap gap-2">
          {[...subjects, { id: ERASE, name: 'Clear periods' }].map(({ id, name }) => (
            <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 font-semibold hover:bg-muted has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40">
              <input type="radio" name="subject" value={id} checked={chosen === id} onChange={() => { setChosen(id); setNote(null) }} className="sr-only" />
              {name}{id !== ERASE && <span className="font-normal tabular-nums" aria-label={`${count(id)} periods a week`}>{count(id)}</span>}
            </label>
          ))}
        </div>
      </fieldset>

      {subject && plan && (
        <div className="mb-6 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field id="teacher" label={`Teacher for ${subject.name}`}>
            <Select id="teacher" value={plan.teacher_id} onChange={(event) => setPlan({ teacher_id: event.target.value })}>
              <option value="" disabled>Choose</option>
              {teachers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </Select>
          </Field>
          <Field id="room" label="Room, if not their own" optional><Input id="room" value={plan.room} maxLength={30} autoComplete="off" onChange={(event) => setPlan({ room: event.target.value })} /></Field>
          {brush && different > 0 && (
            <Button type="button" variant="outline" onClick={() => {
              const result = reassign(week, brush, busy)
              setWeek(result.week)
              setNote(skippedNote(result.skipped))
            }}>Use for {different === 1 ? 'the 1 lesson' : `all ${different} lessons`} already placed</Button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-3xl table-fixed border-collapse text-base">
          <thead>
            <tr className="border-b">
              <th scope="col" className="w-24 px-3 py-2 text-left">Period</th>
              {DAYS.map((day) => <th key={day} scope="col" className="border-l px-2 py-2 text-left">{day}</th>)}
            </tr>
          </thead>
          <tbody>
            {withBreaks(periods).map((row) => 'period' in row ? (
              <tr key={row.period.period_no} className="border-b last:border-b-0">
                <th scope="row" className="px-3 py-2 text-left align-top">{row.period.period_no}<span className="block text-sm font-normal whitespace-nowrap text-muted-foreground">{shortTime(row.period.start_time)} to {shortTime(row.period.end_time)}</span></th>
                {DAYS.map((day, i) => {
                  const at = slot(i + 1, row.period.period_no)
                  const lesson = week[at]
                  const found = brush && clash(busy, at, brush)
                  const subjectName = lesson && subjects.find(({ id }) => id === lesson.subject_id)?.name
                  return (
                    <td key={day} className="h-px border-l p-0">
                      <button type="button" disabled={pending} aria-disabled={Boolean(found) || undefined} onClick={() => tap(at)}
                        className={cn('flex h-full min-h-18 w-full flex-col items-start px-2 py-2 text-left leading-snug outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset',
                          lesson && lesson.subject_id === chosen && 'bg-primary/10', found && 'bg-[repeating-linear-gradient(135deg,var(--muted)_0_6px,transparent_6px_12px)]')}>
                        <span className="sr-only">{day}, period {row.period.period_no}: </span>
                        {lesson ? (
                          <>
                            <span className="max-w-full font-semibold break-words">{subjectName}</span>
                            <span className="max-w-full text-sm break-words text-muted-foreground">{names.get(lesson.teacher_id)}{lesson.room && `, ${lesson.room}`}</span>
                            {!here.has(lesson.teacher_id) && <span className="text-sm text-wait">Needs a new teacher</span>}
                          </>
                        ) : !found && <span className="sr-only">empty</span>}
                        {found && !lesson && <span className="text-sm text-muted-foreground">{found.what === 'teacher' ? 'Teacher' : 'Room'} in {found.section}</span>}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ) : (
              <tr key={row.from} className="border-b"><td colSpan={7} className="px-3 py-1 text-muted-foreground">Break, {shortTime(row.from)} to {shortTime(row.to)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label htmlFor="copy">Make every day like</label>
        <Select id="copy" value={copyFrom} onChange={(event) => setCopyFrom(Number(event.target.value))} className="w-40">{DAYS.map((day, i) => <option key={day} value={i + 1}>{day}</option>)}</Select>
        <Button type="button" variant="outline" disabled={pending} onClick={() => {
          const result = copyDay(week, copyFrom, periods.map(({ period_no }) => period_no), busy)
          setWeek(result.week)
          setNote(skippedNote(result.skipped))
        }}>Copy to the other days</Button>
      </div>

      <div className="sticky bottom-0 -mx-4 mt-6 space-y-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <p role="status" className="font-semibold text-wait empty:hidden">{note}</p>
        <Message message={changed && !message?.failed ? null : message} />
        <div className="flex items-center justify-between gap-4">
          <p>{Object.keys(week).length} of {periods.length * DAYS.length} periods filled</p>
          <Button disabled={pending || !changed} onClick={() => run(() => saveTimetable(section, week), () => setBefore(week))}>{pending ? 'Saving…' : 'Save timetable'}</Button>
        </div>
      </div>
    </div>
  )
}
