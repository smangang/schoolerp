'use client'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_GRADES } from '@/lib/exams'
import { useAction } from '@/lib/use-action'
import { deleteExam, saveSettings } from '../../actions'
import type { Exam } from '../../data'

export function Settings({ exam }: { exam: Exam }) {
  const { message, pending, run } = useAction()
  const locked = exam.results_published
  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveSettings(exam.id, data))
    }}>
      <fieldset disabled={locked} className="space-y-6 rounded-lg border bg-card p-5">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="name" label="Name"><Input id="name" name="name" defaultValue={exam.name} maxLength={80} required /></Field>
          <Field id="term" label="Term"><Input id="term" name="term" defaultValue={exam.term} maxLength={40} required /></Field>
          <Field id="pass" label="Pass mark in %"><Input id="pass" name="pass" type="number" min={0} max={100} defaultValue={exam.pass_percent} required /></Field>
        </div>
        <label htmlFor="show_rank" className="flex items-center gap-3"><input id="show_rank" name="show_rank" type="checkbox" defaultChecked={exam.show_rank} className="size-5 accent-primary" />Print the rank in class on report cards</label>
        <fieldset>
          <legend className="text-xl font-bold">Grades</legend>
          <p className="mb-3 text-muted-foreground">Each grade starts at its percentage and runs up to the next one. The next exam you add starts with the same grades.</p>
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {Array.from({ length: MAX_GRADES }, (_, i) => (
              <li key={i} className="flex items-center gap-3">
                <Input name={`grade-${i}`} aria-label={`Grade ${i + 1}`} defaultValue={exam.grades[i]?.grade} maxLength={12} className="w-24" />
                from
                <Input name={`from-${i}`} aria-label={`Grade ${i + 1} starts from %`} type="number" min={0} max={100} defaultValue={exam.grades[i]?.from} className="w-24" />%
              </li>
            ))}
          </ul>
        </fieldset>
        <Message message={message} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending || locked}>{pending ? 'Saving…' : 'Save'}</Button>
          <Button type="button" variant="outline" className="text-destructive" disabled={pending || locked} onClick={() => {
            if (window.confirm(`Delete ${exam.name} and its list of papers?`)) run(() => deleteExam(exam.id))
          }}>Delete exam</Button>
        </div>
      </fieldset>
    </form>
  )
}
