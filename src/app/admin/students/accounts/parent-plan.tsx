'use client'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import type { AccountPlan } from '@/lib/class-accounts'
import { makeClassAccounts, remakeSlips } from './actions'
import { count, useSlips, Waiting, type SlipPlace } from './slips'

export function ParentPlan({ plan, have, waiting, ...place }: SlipPlace & { plan: AccountPlan; have: number; waiting: number }) {
  const { run, pending, panel, sheet } = useSlips(place)
  const { id } = place.section
  return (
    <>
      <div className="max-w-2xl space-y-6 print:hidden">
        {panel}
        {plan.make.length + plan.join.length > 0 && (
          <section aria-labelledby="new" className="space-y-3">
            <h2 id="new" className="text-xl font-bold">{plan.make.length ? count(plan.make.length, 'new account', 'new accounts') : 'Brothers and sisters to add'}</h2>
            <ul className="divide-y rounded-lg border bg-card">
              {plan.make.map(({ mobile, name, students }) => <li key={mobile} className="flex flex-wrap justify-between gap-x-6 px-4 py-2.5"><span className="min-w-0 break-words"><span className="font-semibold">{name}</span>, for {students.map(({ full_name }) => full_name).join(' and ')}</span><span className="tabular-nums">{mobile}</span></li>)}
              {plan.join.map(({ name, student }) => <li key={student.id} className="px-4 py-2.5 break-words"><span className="font-semibold">{student.full_name}</span> joins the account {name} already has</li>)}
            </ul>
            <Button type="button" disabled={pending} onClick={() => run(() => makeClassAccounts(id))}>{pending ? 'Working…' : plan.make.length ? `Make ${count(plan.make.length, 'account', 'accounts')}` : `Add ${count(plan.join.length, 'student', 'students')}`}</Button>
          </section>
        )}
        {plan.check.length > 0 && (
          <section aria-labelledby="check" className="space-y-3">
            <h2 id="check" className="text-xl font-bold">{count(plan.check.length, 'student needs', 'students need')} a look first</h2>
            <p className="text-muted-foreground">Correct the record, or add the parent there. These are left out until then.</p>
            <ul className="divide-y rounded-lg border bg-card">
              {plan.check.map(({ student, reason }) => <li key={student.id} className="px-4 py-2.5 break-words"><Link href={`/admin/students/${student.id}`} className="font-semibold text-primary underline underline-offset-4">{student.full_name}</Link><span className="block">{reason}</span></li>)}
            </ul>
          </section>
        )}
        {have > 0 && <Waiting have={`${count(have, 'student has', 'students have')} a parent account`} waiting={waiting} who={['parent', 'parents']} pending={pending} onRemake={() => run(() => remakeSlips(id))} />}
      </div>
      {sheet}
    </>
  )
}
