import { Check } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { today } from '@/lib/dates'
import { periods, type Days } from '@/lib/reports'
import { cn } from '@/lib/utils'

/** The days that every figure below is about. */
export function Period({ path, days: { from, to }, year, problem }: { path: string; days: Days; year: { name: string; start_date: string } | null; problem: string | null }) {
  return (
    <section aria-label="Days" className="mb-8 print:hidden">
      <ul className="mb-4 flex flex-wrap gap-2">
        {periods(year).map((one) => {
          const chosen = one.from === from && one.to === to
          return <li key={one.name}><Link href={`${path}?from=${one.from}&to=${one.to}`} aria-current={chosen ? 'true' : undefined} className={cn('flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40', chosen ? 'border-primary font-bold' : 'border-input')}>{chosen && <Check aria-hidden className="size-4" strokeWidth={3} />}{one.name}</Link></li>
        })}
      </ul>
      <form action={path} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 font-semibold">From<Input type="date" name="from" defaultValue={from} key={from} max={today()} required className="w-44 font-normal" /></label>
        <label className="grid gap-1 font-semibold">To<Input type="date" name="to" defaultValue={to} key={to} required className="w-44 font-normal" /></label>
        <Button variant="outline">Show these days</Button>
      </form>
      {problem && <p role="alert" className="mt-3 font-semibold text-destructive">{problem}</p>}
    </section>
  )
}
