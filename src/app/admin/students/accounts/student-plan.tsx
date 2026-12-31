'use client'
import { Button } from '@/components/ui/button'
import { makeStudentAccounts, remakeStudentSlips } from './actions'
import { count, useSlips, Waiting, type SlipPlace } from './slips'

export function StudentPlan({ make, have, waiting, ...place }: SlipPlace & { make: { id: string; full_name: string; admission_no: string }[]; have: number; waiting: number }) {
  const { run, pending, panel, sheet } = useSlips(place)
  const { id } = place.section
  return (
    <>
      <div className="max-w-2xl space-y-6 print:hidden">
        {panel}
        {make.length > 0 && (
          <section aria-labelledby="new" className="space-y-3">
            <h2 id="new" className="text-xl font-bold">{count(make.length, 'new account', 'new accounts')}</h2>
            <Button type="button" disabled={pending} onClick={() => run(() => makeStudentAccounts(id))}>{pending ? 'Working…' : `Make ${count(make.length, 'account', 'accounts')}`}</Button>
            <ul className="divide-y rounded-lg border bg-card">
              {make.map((student) => <li key={student.id} className="flex flex-wrap justify-between gap-x-6 px-4 py-2.5"><span className="min-w-0 font-semibold break-words">{student.full_name}</span><span>{student.admission_no}</span></li>)}
            </ul>
          </section>
        )}
        {have > 0 && <Waiting have={`${count(have, 'student has', 'students have')} an account`} waiting={waiting} who={['student', 'students']} pending={pending} onRemake={() => run(() => remakeStudentSlips(id))} />}
      </div>
      {sheet}
    </>
  )
}
