'use client'
import { useEffect, useState } from 'react'
import { Message } from '@/components/message'
import { PrintButton } from '@/components/print-button'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { candidates, changedPicks, dayLoad, lessonKey, savedPicks, suggest, type CoverLesson, type CoverTeacher, type Picks } from '@/lib/cover'
import { randomId } from '@/lib/random-id'
import { shortTime, type Period } from '@/lib/timetable'
import { useAction } from '@/lib/use-action'
import { recordAbsence, saveCover } from './actions'

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`)

/** The lessons of everyone who is away, with a substitute for each. Past days are only shown. */
export function CoverForm({ day, lessons, teachers, periods, past }: { day: string; lessons: CoverLesson[]; teachers: CoverTeacher[]; periods: Period[]; past: boolean }) {
  const { message, pending, run } = useAction()
  const [picks, setPicks] = useState<Picks>({})
  // Only what differs from the saved choice is kept, so a refreshed page is never covered by an old one.
  const all = { ...savedPicks(lessons), ...picks }
  const changes = changedPicks(lessons, all)
  const changed = changes.length > 0
  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])
  const names = new Map(teachers.map(({ id, full_name }) => [id, full_name]))
  const times = new Map(periods.map((period) => [period.period_no, `${shortTime(period.start_time)} to ${shortTime(period.end_time)}`]))
  const absent = [...new Map(lessons.map(({ absent_id, absent, half }) => [absent_id, { name: absent, half }]))]
  const open = lessons.filter((lesson) => !lesson.half && !all[lessonKey(lesson)]).length

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        {past ? <span /> : <p className={`text-lg font-semibold ${open ? 'text-wait' : 'text-open'}`}>{open ? `${count(open, 'lesson has', 'lessons have')} no teacher` : 'Every lesson has a teacher'}</p>}
        <div className="flex flex-wrap gap-3">
          {open > 0 && !past && <Button type="button" variant="outline" disabled={pending} onClick={() => setPicks(suggest(lessons, teachers, all))}>Suggest substitutes</Button>}
          {!changed && <PrintButton />}
        </div>
      </div>
      <div className="space-y-6">
        {absent.map(([id, { name, half }]) => (
          <section key={id} aria-label={name} className="break-inside-avoid">
            <h2 className="mb-2 text-xl font-bold break-words">{name}{half && <span className="font-normal text-wait">, away for half the day</span>}</h2>
            <ul className="divide-y rounded-lg border bg-card">
              {lessons.filter(({ absent_id }) => absent_id === id).map((lesson) => {
                const key = lessonKey(lesson), chosen = all[key], free = past ? [] : candidates(lesson, lessons, teachers, all)
                return (
                  <li key={key} className="grid grid-cols-[6.5rem_1fr] items-center gap-x-4 gap-y-2 px-4 py-3 leading-snug sm:grid-cols-[6.5rem_1fr_20rem] print:grid-cols-[6.5rem_1fr_1fr] print:py-1.5">
                    <span className="font-semibold">Period {lesson.period}<span className="block font-normal whitespace-nowrap text-muted-foreground tabular-nums">{times.get(lesson.period)}</span></span>
                    <span className="min-w-0"><span className="block font-semibold break-words">{lesson.section}</span><span className="text-muted-foreground">{lesson.subject}</span></span>
                    {past ? <span className="col-start-2 sm:col-start-auto">{lesson.substitute}</span> : (
                      <>
                        <span className="col-span-2 sm:col-span-1 print:hidden">
                          {free.length || chosen ? (
                            <Select aria-label={`Substitute for period ${lesson.period}, ${lesson.section}`} value={chosen} disabled={pending} onChange={(event) => setPicks({ ...picks, [key]: event.target.value })}>
                              <option value="">{half ? 'No substitute' : 'Choose a teacher'}</option>
                              {free.map((teacher) => (
                                <option key={teacher.id} value={teacher.id}>
                                  {teacher.full_name} ({[teacher.sections.includes(lesson.section_id) && 'teaches this class', count(dayLoad(teacher, lessons, all), 'lesson that day', 'lessons that day'), teacher.half && 'half a day of leave'].filter(Boolean).join(', ')})
                                </option>
                              ))}
                            </Select>
                          ) : <span className="text-wait">Nobody is free in this period</span>}
                        </span>
                        <span className="hidden print:block">{names.get(chosen) ?? ''}</span>
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      {!past && (
        <div className="mt-6 space-y-4 print:hidden">
          <Message message={message} />
          <Button type="button" disabled={pending || !changed} onClick={() => run(() => saveCover(day, changes), () => setPicks({}))}>{pending ? 'Saving…' : 'Save substitutes'}</Button>
        </div>
      )}
    </>
  )
}

/** For somebody who called in the morning and did not ask for leave. */
export function AwayForm({ day, teachers }: { day: string; teachers: { id: string; full_name: string }[] }) {
  const { message, pending, run } = useAction()
  const [id, setId] = useState(randomId)
  const [teacher, setTeacher] = useState('')
  const chosen = teachers.some((row) => row.id === teacher) ? teacher : ''
  return (
    <form className="mt-10 rounded-lg border bg-card p-5 print:hidden" onSubmit={(event) => {
      event.preventDefault()
      run(() => recordAbsence(id, chosen, day), () => { setId(randomId()); setTeacher('') })
    }}>
      <label htmlFor="away" className="mb-1 block text-xl font-bold">Somebody else is away?</label>
      <p id="away-hint" className="mb-3 text-muted-foreground">This records one day of approved leave. If it was a mistake, change the decision under Leave.</p>
      <div className="flex flex-wrap gap-3">
        <Select id="away" aria-describedby="away-hint" className="min-w-0 flex-1 basis-56" value={chosen} required disabled={pending} onChange={(event) => setTeacher(event.target.value)}>
          <option value="" disabled>Choose a teacher</option>
          {teachers.map((row) => <option key={row.id} value={row.id}>{row.full_name}</option>)}
        </Select>
        <Button variant="outline" disabled={pending}>{pending ? 'Saving…' : 'Mark as away'}</Button>
      </div>
      <div className="mt-4"><Message message={message} /></div>
    </form>
  )
}
