'use client'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { finishSetup, skipStep } from './actions'

export function SkipButton({ step, title, skipped }: { step: string; title: string; skipped: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <>
      <button type="button" disabled={pending} aria-label={skipped ? `Do ${title} after all` : `Skip ${title}`} className="text-muted-foreground underline underline-offset-4 disabled:opacity-50" onClick={() => run(() => skipStep(step, !skipped))}>{skipped ? 'Do it after all' : 'Not needed'}</button>
      {message?.failed && <span role="alert" className="text-destructive">{message.text}</span>}
    </>
  )
}

export function FinishButton() {
  const { message, pending, run } = useAction()
  return (
    <div>
      <Button type="button" disabled={pending} onClick={() => run(finishSetup)}>{pending ? 'Finishing…' : 'Finish setup'}</Button>
      {message?.failed && <p role="alert" className="mt-2 text-destructive">{message.text}</p>}
    </div>
  )
}
