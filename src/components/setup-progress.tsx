import { Check, Circle, Minus } from 'lucide-react'
import type { Step } from '@/lib/setup'
import { cn } from '@/lib/utils'

export function SetupBar({ settled, total }: { settled: number; total: number }) {
  return (
    <div role="progressbar" aria-label="Setup" aria-valuemin={0} aria-valuemax={total} aria-valuenow={settled} className="h-2 overflow-hidden rounded-full bg-muted">
      <div className="h-full bg-open transition-[width] motion-reduce:transition-none" style={{ width: `${(settled / total) * 100}%` }} />
    </div>
  )
}

const LOOK = { done: { Icon: Check, tone: 'text-open', label: 'Done' }, skipped: { Icon: Minus, tone: 'text-muted-foreground', label: 'Not needed' }, open: { Icon: Circle, tone: 'text-muted-foreground', label: 'To do' } }

export function StepIcon({ state, className }: { state: Step['state']; className?: string }) {
  const { Icon, tone, label } = LOOK[state]
  return <Icon role="img" aria-label={label} className={cn('size-5 shrink-0', tone, className)} />
}
