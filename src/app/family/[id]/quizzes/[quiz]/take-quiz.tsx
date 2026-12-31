'use client'
import { useEffect, useState } from 'react'
import { FINISHED } from '@/app/family/quiz-sender'
import { Button } from '@/components/ui/button'
import { type Answers, type AskedQuestion, keptKey, readKept } from '@/lib/quizzes'
import { randomId } from '@/lib/random-id'

interface Props { student: string; quiz: string; title: string; version: number; questions: AskedQuestion[] }

/** Every answer is kept on the phone as it is chosen, so a lost connection or a closed page loses nothing. */
export function TakeQuiz({ student, quiz, title, version, questions }: Props) {
  const key = keptKey(student, quiz)
  const total = questions.length
  // Null until the page has looked for answers from before.
  const [state, setState] = useState<{ attempt: string; answers: Answers; finished: boolean } | null>(null)
  const [unkept, setUnkept] = useState(false)
  useEffect(() => {
    let kept = null
    try { kept = readKept(localStorage.getItem(key)) } catch { /* Storage is refused: answering still works. */ }
    setState(kept?.version === version && kept.answers.length === total ? kept : { attempt: randomId(), answers: Array<null>(total).fill(null), finished: false })
  }, [key, version, total])

  const update = (answers: Answers, finished = false) => {
    if (!state) return
    const { attempt } = state
    try {
      localStorage.setItem(key, JSON.stringify({ attempt, answers, finished, version, title }))
    } catch {
      // The answers can only be sent from storage, so say why nothing happens.
      if (finished) return setUnkept(true)
    }
    setState({ attempt, answers, finished })
    if (finished) window.dispatchEvent(new Event(FINISHED))
  }
  const answers = state?.answers ?? []
  const open = total - answers.filter((one) => one !== null).length

  if (state?.finished) return <p className="rounded-lg border bg-card p-6 text-lg font-semibold">Finished. Your score appears here as soon as the school has your answers.</p>
  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      if (!open || window.confirm(`${open === 1 ? '1 question has' : `${open} questions have`} no answer. Finish anyway?`)) update(answers, true)
    }}>
      <ol className="space-y-5">
        {questions.map(({ text, options }, i) => (
          <li key={i}>
            <fieldset disabled={!state} className="rounded-lg border bg-card p-5">
              <legend className="sr-only">Question {i + 1}: {text}</legend>
              <p aria-hidden className="text-lg font-semibold break-words whitespace-pre-line">{i + 1}. {text}</p>
              <div className="mt-3 space-y-2">
                {options.map((option, at) => (
                  <label key={at} className="flex cursor-pointer items-center gap-3 rounded-md border-2 border-border px-4 py-3 has-checked:border-primary has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/40">
                    <input type="radio" name={`question-${i}`} checked={answers[i] === at} onChange={() => update(answers.map((one, n) => (n === i ? at : one)))} className="size-5 shrink-0 accent-primary outline-none" />
                    <span className="min-w-0 break-words">{option}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      {unkept && <p role="alert" className="mt-5 border-l-4 border-closed bg-card px-4 py-3 text-destructive">This browser does not let the portal keep your answers, so they cannot be sent. Open the portal in a normal window, not a private one.</p>}
      <div className="sticky bottom-0 mt-5 flex items-center justify-between gap-4 border-t bg-background py-4">
        <p className="tabular-nums">{total - open} of {total} answered</p>
        <Button disabled={!state}>Finish</Button>
      </div>
    </form>
  )
}
