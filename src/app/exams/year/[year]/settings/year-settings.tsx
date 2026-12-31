'use client'
import { useState } from 'react'
import { GradeFields } from '@/app/exams/grade-fields'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Grade } from '@/lib/exams'
import { useAction } from '@/lib/use-action'
import { saveYearReport } from '../../actions'
import type { YearReport } from '../../data'

export function YearSettingsForm({ year, exams, start }: { year: string; exams: YearReport['exams']; start: { pass_percent: number; show_rank: boolean; grades: Grade[] } }) {
  const { message, pending, run } = useAction()
  const [weights, setWeights] = useState<Record<string, string>>(() => Object.fromEntries(exams.map(({ id, weight }) => [id, weight ? String(weight) : ''])))
  const sum = Object.values(weights).reduce((total, weight) => total + (Number(weight) || 0), 0)
  return (
    <form className="space-y-6 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveYearReport(year, data))
    }}>
      <fieldset>
        <legend className="text-xl font-bold">How much each exam counts</legend>
        <p className="mb-3 text-muted-foreground">Leave an exam empty if it does not count. A class that did not take one of them gets its result from the others.</p>
        <ul className="divide-y border-y">
          {exams.map((exam) => (
            <li key={exam.id} className="flex items-center justify-between gap-4 py-2">
              <label htmlFor={exam.id} className="min-w-0 break-words"><span className="font-semibold">{exam.name}</span>, {exam.term}</label>
              <span className="flex shrink-0 items-center gap-2"><Input id={exam.id} name={`weight-${exam.id}`} type="number" min={0} max={100} value={weights[exam.id]} onChange={(event) => setWeights({ ...weights, [exam.id]: event.target.value })} className="w-24" />%</span>
            </li>
          ))}
        </ul>
        <p className={`mt-2 text-right font-semibold ${sum === 100 ? 'text-open' : 'text-wait'}`}>Together {sum}%{sum !== 100 && ', needs 100%'}</p>
      </fieldset>
      <Field id="pass" label="Pass mark in %" hint="A student passes the year by reaching it in the year result of every subject, even if one exam was below it."><Input id="pass" name="pass" type="number" min={0} max={100} defaultValue={start.pass_percent} required aria-describedby="pass-hint" className="max-w-32" /></Field>
      <label htmlFor="show_rank" className="flex items-center gap-3"><input id="show_rank" name="show_rank" type="checkbox" defaultChecked={start.show_rank} className="size-5 accent-primary" />Print the rank in class on report cards</label>
      <GradeFields grades={start.grades} note="These are for the year result only." />
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
    </form>
  )
}
