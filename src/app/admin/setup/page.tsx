import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SetupBar, StepIcon } from '@/components/setup-progress'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { setupExtras, setupSteps, setupSummary } from '@/lib/setup'
import { getSetup } from '@/lib/setup-data'
import { FinishButton, SkipButton } from './setup-buttons'

export const metadata: Metadata = { title: 'Setup checklist' }

export default async function SetupChecklistPage() {
  const facts = await getSetup()
  if (!facts) redirect('/portal')
  const steps = setupSteps(facts), { settled, total, next } = setupSummary(steps)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Set up your school</h1>
      <p className="mt-2 mb-3 text-lg">{facts.finished_at ? `Finished on ${formatDate(facts.finished_at)}. ${settled} of ${total} steps are complete now.` : next ? `${settled} of ${total} steps are complete. Go from top to bottom, because later steps build on earlier ones.` : 'Every step is complete. The portal is ready to use.'}</p>
      <SetupBar settled={settled} total={total} />
      {!next && !facts.finished_at && <div className="mt-6"><FinishButton /></div>}
      <ol aria-label="Steps" className="mt-6 divide-y rounded-lg border bg-card">
        {steps.map((step) => (
          <li key={step.key} className="grid grid-cols-[1.25rem_1fr] gap-x-4 px-4 py-4 sm:grid-cols-[1.25rem_1fr_auto] sm:items-center sm:px-5">
            <StepIcon state={step.state} className="mt-1 self-start" />
            <div className="min-w-0">
              <h2 className="text-lg font-bold">{step.title}</h2>
              <p className="text-muted-foreground">{step.why}</p>
              {step.left && step.state === 'open' && <p className="break-words text-wait">{step.left}</p>}
            </div>
            <div className="col-start-2 mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-start-3 sm:mt-0 sm:justify-end">
              {step.skippable && step.state !== 'done' && <SkipButton step={step.key} title={step.title} skipped={step.state === 'skipped'} />}
              {step.state !== 'skipped' && <Link href={step.href} aria-label={`Open ${step.title}`} className={buttonVariants({ variant: step.key === next?.key ? 'default' : 'outline' })}>{step.state === 'done' ? 'Change' : 'Open'}</Link>}
            </div>
          </li>
        ))}
      </ol>
      <section aria-labelledby="extras" className="mt-10">
        <h2 id="extras" className="text-xl font-bold">When you are ready</h2>
        <p className="mb-3 text-muted-foreground">The portal works without these, so they do not count above.</p>
        <ul className="divide-y rounded-lg border bg-card">
          {setupExtras(facts).map(({ title, why, href, on }) => (
            <li key={title} className="flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3 sm:px-5">
              <span className="min-w-0"><Link href={href} className="font-semibold text-primary underline underline-offset-4">{title}</Link><span className="block text-muted-foreground">{why}</span></span>
              <span className={on ? 'text-open' : 'text-muted-foreground'}>{on ? 'In use' : 'Not yet'}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
