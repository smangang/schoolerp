'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { formatDate } from '@/lib/dates'
import { describeMove, describePlace, type PlanSection, type PlanStudent } from '@/lib/next-year'
import type { ClassOption } from '@/lib/students'
import { useAction } from '@/lib/use-action'
import { cn } from '@/lib/utils'
import { chooseSection, chooseStudents, startYear, undoYear } from './actions'

function Places({ classes }: { classes: ClassOption[] }) {
  return classes.map(({ id, name, sections }) => (
    <optgroup key={id} label={name}>
      {sections.map((section) => <option key={section.id} value={`${id}|${section.id}`}>{name} {section.section_name}</option>)}
      <option value={`${id}|`}>{name}, no section yet</option>
    </optgroup>
  ))
}

/** One row for each section. Every choice is saved at once. */
export function SectionPlan({ year, sections, classes }: { year: string; sections: (PlanSection & { usual: string })[]; classes: ClassOption[] }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-lg border bg-card">
        {sections.map((row) => {
          const place = row.section_id ?? row.class_id
          return (
            <li key={place} className="grid items-center gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_16rem]">
              <div>
                <p><span className="text-lg font-semibold">{row.name}</span>{!row.section_id && <span className="text-wait"> no section</span>}</p>
                <p className="text-muted-foreground">
                  <Link href={`/admin/classes/next/${place}`} aria-label={`Students of ${row.name}`} className="text-primary underline underline-offset-4">{row.students === 1 ? '1 student' : `${row.students} students`}</Link>
                  {row.own > 0 && `, ${row.own} with their own choice`}
                </p>
              </div>
              <Select key={row.choice ?? ''} aria-label={`Where ${row.name} goes`} defaultValue={row.choice ?? ''} disabled={pending} onChange={(event) => {
                const choice = event.target.value
                run(() => chooseSection(year, row.class_id, row.section_id, choice))
              }}>
                <option value="">{row.usual}</option>
                <option value="stay">Stay in {row.name}</option>
                <option value="leave">Leave the school</option>
                <Places classes={classes} />
              </Select>
            </li>
          )
        })}
      </ul>
      <Message message={message} />
    </div>
  )
}

export function StudentPlan({ year, students, classes, recent }: { year: string; students: PlanStudent[]; classes: ClassOption[]; recent: boolean }) {
  const { message, pending, run } = useAction()
  const [ticked, setTicked] = useState<string[]>([])
  const [choice, setChoice] = useState('stay')
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      run(() => chooseStudents(year, ticked, choice), () => setTicked([]))
    }}>
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-b bg-background px-4 py-3">
        <label htmlFor="choice" className="font-semibold">{ticked.length === 1 ? '1 ticked student' : `${ticked.length} ticked students`}</label>
        <Select id="choice" value={choice} onChange={(event) => setChoice(event.target.value)} className="w-64">
          <option value="stay">Stay in their class</option>
          <option value="leave">Leave the school</option>
          <option value="">Go with their section</option>
          <Places classes={classes} />
        </Select>
        <Button disabled={pending || !ticked.length}>{pending ? 'Saving…' : 'Save'}</Button>
        <Button type="button" variant="outline" onClick={() => setTicked(ticked.length ? [] : students.map(({ id }) => id))}>{ticked.length ? 'Untick all' : 'Tick all'}</Button>
      </div>
      <Message message={message} />
      <ul className="divide-y rounded-lg border bg-card">
        {students.map((row) => (
          <li key={row.id}>
            <label className="flex cursor-pointer items-start gap-4 px-4 py-3 hover:bg-muted">
              <input type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" checked={ticked.includes(row.id)} onChange={(event) => setTicked(event.target.checked ? [...ticked, row.id] : ticked.filter((id) => id !== row.id))} />
              <span className="flex min-w-0 grow flex-col gap-x-6 sm:flex-row sm:justify-between">
                <span className="min-w-0 break-words">
                  <span className="font-semibold">{row.full_name}</span> <span className="text-muted-foreground">{row.admission_no}</span>
                  {recent && <span className="block text-muted-foreground">{row.from}</span>}
                  {row.added && <span className="block text-wait">Added {formatDate(row.added)}</span>}
                </span>
                <span className={cn('shrink-0', row.own ? 'font-semibold' : 'text-muted-foreground')}>{describePlace(row)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </form>
  )
}

export function StartYear({ year, name, counts, warnings, blocked }: { year: string; name: string; counts: { up: number; stay: number; leave: number }; warnings: number; blocked: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const renumber = new FormData(event.currentTarget).get('rolls') === 'name'
      const open = warnings === 1 ? '\n\nThere is still 1 thing to check on this page.' : warnings ? `\n\nThere are still ${warnings} things to check on this page.` : ''
      if (window.confirm(`Start ${name} now?\n\n${describeMove(counts)}${open}`)) run(() => startYear(year, renumber, counts))
    }}>
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Roll numbers</legend>
        <label className="flex gap-3"><input type="radio" name="rolls" value="name" defaultChecked className="mt-1 size-5 shrink-0 accent-primary" />New ones in every section, in the order of the names</label>
        <label className="flex gap-3"><input type="radio" name="rolls" value="keep" className="mt-1 size-5 shrink-0 accent-primary" />Keep the old ones. Where two are the same, one stays empty</label>
      </fieldset>
      <Message message={message} />
      <Button disabled={pending || blocked}>{pending ? 'Moving everyone…' : `Move everyone and start ${name}`}</Button>
    </form>
  )
}

export function UndoYear({ from }: { from: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <Button variant="outline" disabled={pending} onClick={() => { if (window.confirm(`Put everyone back in the old class and go back to ${from}? Your plan is kept.`)) run(undoYear) }}>{pending ? 'Putting everyone back…' : 'Undo the move'}</Button>
      <Message message={message} />
    </div>
  )
}
