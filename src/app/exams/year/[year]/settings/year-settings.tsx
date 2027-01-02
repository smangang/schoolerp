'use client'
import Link from 'next/link'
import { useState } from 'react'
import { GradeFields } from '@/app/exams/grade-fields'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAction } from '@/lib/use-action'
import { MAX_PART_PASSES, STAGES, type Stage, type YearRules } from '@/lib/year-report'
import { saveYearReport } from '../../actions'
import type { YearReport, YearRulesOfSchool } from '../../data'

const Tick = ({ name, label, hint, value, checked }: { name: string; label: string; hint?: string; value?: string; checked: boolean }) => (
  <label className="flex items-start gap-3">
    <input name={name} type="checkbox" value={value} defaultChecked={checked} className="mt-1 size-5 shrink-0 accent-primary" />
    <span>{label}{hint && <span className="block text-muted-foreground">{hint}</span>}</span>
  </label>
)

function StageRules({ stage, rules, classes, subjects }: { stage: Stage; rules: YearRules; classes: string[]; subjects: string[] }) {
  const name = (field: string) => `${stage}-${field}`
  const [lines, setLines] = useState(Math.max(rules.part_passes.length + 1, 2))
  const always = rules.always.map((subject) => subject.toLowerCase())
  return (
    <details className="rounded-lg border bg-card">
      <summary className="cursor-pointer px-5 py-4"><span className="text-xl font-bold">{STAGES[stage]}</span><span className="block text-muted-foreground">{classes.join(', ') || 'No class of the school'}</span></summary>
      <div className="space-y-6 border-t p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={name('pass')} label="Pass mark of a subject in %" hint="Of theory and practical together."><Input id={name('pass')} name={name('pass')} type="number" defaultValue={rules.pass_percent} aria-describedby={`${name('pass')}-hint`} className="max-w-32" /></Field>
          <Field id={name('total')} label="Pass mark of the total in %" optional hint="Empty if only the subjects decide."><Input id={name('total')} name={name('total')} type="number" defaultValue={rules.total_pass ?? ''} aria-describedby={`${name('total')}-hint`} className="max-w-32" /></Field>
        </div>
        <fieldset>
          <legend className="text-xl font-bold">Theory and practical passed separately</legend>
          <p className="mb-3 text-muted-foreground">A practical paper also stands for internal marks. Where the full marks are not in this list, the pass mark of a subject applies to each part.</p>
          <ul className="space-y-2">
            {Array.from({ length: lines }, (_, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3">
                <Select name={name(`type-${i}`)} aria-label={`Line ${i + 1}, part`} defaultValue={rules.part_passes[i]?.type} className="w-36"><option>Theory</option><option>Practical</option></Select>
                <span className="flex items-center gap-2">out of <Input name={name(`full-${i}`)} aria-label={`Line ${i + 1}, full marks`} type="number" defaultValue={rules.part_passes[i]?.full} className="w-22" /></span>
                <span className="flex items-center gap-2">needs <Input name={name(`least-${i}`)} aria-label={`Line ${i + 1}, pass mark`} type="number" defaultValue={rules.part_passes[i]?.pass} className="w-22" /></span>
              </li>
            ))}
          </ul>
          {lines < MAX_PART_PASSES && <Button type="button" variant="outline" className="mt-3" onClick={() => setLines(lines + 1)}>Add a line</Button>}
        </fieldset>
        <fieldset>
          <legend className="text-xl font-bold">Subjects in the total</legend>
          <div className="mt-2 space-y-4">
            <Field id={name('best')} label="How many subjects count" optional hint="With an extra elective, only the best ones count. Empty means all."><Input id={name('best')} name={name('best')} type="number" defaultValue={rules.best_of ?? ''} aria-describedby={`${name('best')}-hint`} className="max-w-32" /></Field>
            {subjects.length > 0 && (
              <div role="group" aria-labelledby={name('always')}>
                <p id={name('always')} className="mb-2">These always count, if the student takes them:</p>
                <div className="grid gap-2 sm:grid-cols-3">{subjects.map((subject) => <Tick key={subject} name={name('always')} value={subject} label={subject} checked={always.includes(subject.toLowerCase())} />)}</div>
              </div>
            )}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-xl font-bold">Printed on the card</legend>
          <div className="mt-2 space-y-2">
            <Tick name={name('show_grades')} label="Grade of each subject" checked={rules.show_grades} />
            <Tick name={name('show_total')} label="Total marks and percentage" checked={rules.show_total} />
            <Tick name={name('show_division')} label="Division" hint="Distinction from 80%, first from 60%, second from 45%, third from 33%. Also letter marks for 80% in a subject." checked={rules.show_division} />
            <Tick name={name('show_rank')} label="Rank in class" hint="Families see it too." checked={rules.show_rank} />
          </div>
        </fieldset>
        <GradeFields grades={rules.grades} prefix={`${stage}-`} note="These are for the year result only." />
        <fieldset>
          <legend className="mb-2 text-xl font-bold">Activities and conduct</legend>
          <div className="space-y-4">
            <Field id={name('activities')} label="What the class teacher grades, one on each line" optional><Textarea id={name('activities')} name={name('activities')} rows={4} defaultValue={rules.activities.join('\n')} /></Field>
            <Field id={name('scale')} label="Grades to choose from, the best first" hint="With a comma between them."><Input id={name('scale')} name={name('scale')} defaultValue={rules.scale.join(', ')} aria-describedby={`${name('scale')}-hint`} /></Field>
          </div>
        </fieldset>
      </div>
    </details>
  )
}

export function YearSettingsForm({ year, exams, rules, signed, canSign }: { year: string; exams: YearReport['exams']; rules: YearRulesOfSchool; signed: boolean; canSign: boolean }) {
  const { message, pending, run } = useAction()
  const [weights, setWeights] = useState<Record<string, string>>(() => Object.fromEntries(exams.map(({ id, weight }) => [id, weight ? String(weight) : ''])))
  const [stages, setStages] = useState<Record<string, Stage>>(() => Object.fromEntries(rules.classes.map(({ id, stage }) => [id, stage])))
  const sum = Object.values(weights).reduce((total, weight) => total + (Number(weight) || 0), 0)
  return (
    // The server checks the numbers, because a browser cannot point at a field in a closed group.
    <form noValidate className="space-y-6" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveYearReport(year, data))
    }}>
      <fieldset className="rounded-lg border bg-card p-5">
        <legend className="sr-only">How much each exam counts</legend>
        <h2 className="text-xl font-bold">How much each exam counts</h2>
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

      <section aria-labelledby="rules" className="space-y-3">
        <h2 id="rules" className="text-xl font-bold">Rules for each group of classes</h2>
        <p className="text-muted-foreground">They start with what the boards of Manipur ask. Open a group to check it against the latest circular of the board.</p>
        {(Object.keys(STAGES) as Stage[]).map((stage) => {
          const mine = rules.classes.filter(({ id }) => stages[id] === stage)
          return <StageRules key={stage} stage={stage} rules={rules.stages[stage]} classes={mine.map(({ name }) => name)} subjects={[...new Set([...mine.flatMap(({ subjects }) => subjects), ...rules.stages[stage].always])].sort()} />
        })}
        <details className="rounded-lg border bg-card">
          <summary className="cursor-pointer px-5 py-4"><span className="font-bold">Which class belongs to which group</span></summary>
          <ul className="divide-y border-t">
            {rules.classes.map(({ id, name }) => (
              <li key={id} className="flex items-center justify-between gap-4 px-5 py-2">
                <label htmlFor={`stage-${id}`} className="min-w-0 break-words">{name}</label>
                <Select id={`stage-${id}`} name={`stage-${id}`} value={stages[id]} onChange={(event) => setStages({ ...stages, [id]: event.target.value as Stage })} className="max-w-56">{Object.entries(STAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <div className="rounded-lg border bg-card p-5">
        <Tick name="signed" label="Print the principal’s signature on the cards" checked={signed} />
        {!canSign && <p className="mt-2 text-wait">There is no signature of the principal yet. <Link href="/admin/students/certificates/signatures" className="text-primary underline underline-offset-4">Add it under Signatures</Link> before you publish.</p>}
      </div>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
    </form>
  )
}
