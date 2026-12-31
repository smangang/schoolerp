'use client'
import { useState } from 'react'
import type { Target } from '@/app/homework/data'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { MAX_OPTIONS, MAX_QUESTIONS, MIN_OPTIONS, type Question } from '@/lib/quizzes'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { cn } from '@/lib/utils'
import { saveQuiz } from './actions'

interface Row { key: number; text: string; options: { key: number; text: string }[]; answer: number | null; why: string }

// Keys only tell rows apart on this page.
let last = 0
const option = (text = '') => ({ key: ++last, text })
const blank = (options = 4): Row => ({ key: ++last, text: '', options: Array.from({ length: options }, () => option()), answer: null, why: '' })
const fromQuestion = ({ text, options, answer, why }: Question): Row => {
  const rows = options.map(option)
  return { key: ++last, text, options: rows, answer: rows[answer].key, why }
}

/**
 * Makes a quiz when it gets `targets`, or changes the quiz `id`. `start` fills the form in.
 * After students have answered, `fixed` keeps the number of questions and answers as they are.
 */
export function QuizForm({ targets, id, start, fixed = false }: { targets?: Target[]; id?: string; start?: { title: string; questions: Question[] }; fixed?: boolean }) {
  const { message, pending, run } = useAction()
  const [quiz] = useState(() => id ?? randomId())
  const [target, setTarget] = useState(targets?.length === 1 ? targets[0].value : '')
  const [title, setTitle] = useState(start?.title ?? '')
  const [rows, setRows] = useState<Row[]>(() => start?.questions.map(fromQuestion) ?? [blank()])
  const change = (key: number, part: Partial<Row>) => setRows((all) => all.map((row) => (row.key === key ? { ...row, ...part } : row)))
  const save = (shared: boolean) => run(() => saveQuiz(quiz, {
    title,
    // -1 is no answer, which the check reports with the number of the question.
    questions: rows.map(({ text, options, answer, why }) => ({ text, why, options: options.map((one) => one.text), answer: options.findIndex(({ key }) => key === answer) })),
    ...(targets && { target, shared }),
  }))
  const small = 'text-primary underline underline-offset-4 disabled:opacity-50'

  return (
    <form className="space-y-6" onSubmit={(event) => { event.preventDefault(); save(true) }}>
      <div className="space-y-5 rounded-lg border bg-card p-5">
        {targets && (
          <Field id="target" label="Class and subject">
            <Select id="target" required value={target} onChange={(event) => setTarget(event.target.value)}>
              {targets.length > 1 && <option value="" disabled>Choose</option>}
              {targets.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </Field>
        )}
        <Field id="title" label="Title"><Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Fractions, chapter 7" maxLength={120} required /></Field>
      </div>
      {rows.map((row, i) => {
        const id = `question-${row.key}`
        return (
          <fieldset key={row.key} aria-label={`Question ${i + 1}`} className="space-y-4 rounded-lg border bg-card p-5">
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor={id} className="text-xl font-bold">Question {i + 1}</label>
              {!fixed && rows.length > 1 && <button type="button" disabled={pending} aria-label={`Remove question ${i + 1}`} className="text-destructive underline underline-offset-4" onClick={() => {
                if ((!row.text.trim() && row.options.every(({ text }) => !text.trim())) || window.confirm(`Remove question ${i + 1}?`)) setRows(rows.filter(({ key }) => key !== row.key))
              }}>Remove</button>}
            </div>
            <Textarea id={id} rows={2} maxLength={500} required value={row.text} onChange={(event) => change(row.key, { text: event.target.value })} />
            <div>
              <p className="font-semibold">Answers</p>
              <p className="text-muted-foreground">Mark the right one.</p>
              <ul className="mt-2 space-y-2">
                {row.options.map(({ key, text }, at) => {
                  const right = row.answer === key
                  return (
                    <li key={key} className={cn('flex items-center gap-3 rounded-md border-2 py-1 pr-2 pl-3', right ? 'border-open' : 'border-transparent')}>
                      <input type="radio" name={id} checked={right} onChange={() => change(row.key, { answer: key })} aria-label={`Answer ${at + 1} of question ${i + 1} is right`} className="size-5 shrink-0 accent-open" />
                      <Input aria-label={`Answer ${at + 1} of question ${i + 1}`} maxLength={200} required value={text} onChange={(event) => change(row.key, { options: row.options.map((one) => (one.key === key ? { key, text: event.target.value } : one)) })} />
                      {!fixed && row.options.length > MIN_OPTIONS && <button type="button" disabled={pending} aria-label={`Remove answer ${at + 1} of question ${i + 1}`} className="shrink-0 text-destructive underline underline-offset-4" onClick={() => change(row.key, { options: row.options.filter((one) => one.key !== key) })}>Remove</button>}
                    </li>
                  )
                })}
              </ul>
              {!fixed && row.options.length < MAX_OPTIONS && <button type="button" disabled={pending} className={cn(small, 'mt-2')} onClick={() => change(row.key, { options: [...row.options, option()] })}>Add an answer</button>}
            </div>
            <Field id={`${id}-why`} label="Explanation" optional hint="Students read it after they finish.">
              <Textarea id={`${id}-why`} rows={2} maxLength={500} value={row.why} aria-describedby={`${id}-why-hint`} onChange={(event) => change(row.key, { why: event.target.value })} />
            </Field>
          </fieldset>
        )
      })}
      {!fixed && <Button type="button" variant="outline" disabled={pending || rows.length >= MAX_QUESTIONS} onClick={() => setRows([...rows, blank(rows.at(-1)?.options.length)])}>Add question {rows.length + 1}</Button>}
      <Message message={message} />
      <div className="flex flex-wrap gap-3 border-t pt-6">
        <Button disabled={pending}>{pending ? 'Saving…' : targets ? 'Save and share' : 'Save changes'}</Button>
        {targets && <Button type="button" variant="outline" disabled={pending} onClick={(event) => { if (event.currentTarget.form?.reportValidity()) save(false) }}>Save without sharing</Button>}
      </div>
    </form>
  )
}
