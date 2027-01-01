'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { issueMeritCertificates, setMeritCount } from '../certificates/actions'
import type { MeritClass } from './data'

const LINK = 'text-primary underline underline-offset-4'

export function MeritCount({ year, count }: { year: string; count: number }) {
  const { message, pending, run } = useAction()
  const [chosen, setChosen] = useState(String(count))
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); run(() => setMeritCount(year, Number(chosen))) }}>
      <div className="space-y-1.5"><label htmlFor="count" className="font-semibold">Merit students in each class</label><Select id="count" value={chosen} onChange={(event) => setChosen(event.target.value)}>{[3, 4, 5].map((n) => <option key={n} value={n}>First {n} ranks</option>)}</Select></div>
      <Button variant="outline" disabled={pending || chosen === String(count)}>{pending ? 'Saving…' : 'Save'}</Button>
      {message?.failed && <Message message={message} />}
    </form>
  )
}

export function MeritForm({ year, name, classes }: { year: string; name: string; classes: MeritClass[] }) {
  const { message, pending, run } = useAction()
  // One number for each certificate, kept for a retry after a lost answer.
  const [batch] = useState(randomId)
  const [ids] = useState(() => new Map<string, string>())
  const [left, setLeft] = useState<Set<string>>(new Set())
  const open = classes.flatMap(({ students }) => students).filter(({ certificate }) => !certificate), chosen = open.filter(({ id }) => !left.has(id))
  const idOf = (student: string) => { if (!ids.has(student)) ids.set(student, randomId()); return ids.get(student)! }
  return (
    <form className="space-y-8" onSubmit={(event) => {
      event.preventDefault()
      const picked = Object.fromEntries(chosen.map(({ id }) => [id, idOf(id)]))
      run(() => issueMeritCertificates(year, batch, picked))
    }}>
      {classes.map(({ name: title, size, students }) => (
        <section key={title} aria-label={title}>
          <h2 className="mb-2 text-xl font-bold">{title} <span className="text-base font-normal text-muted-foreground">{size} students</span></h2>
          <ul className="divide-y rounded-lg border bg-card">
            {students.map((row) => (
              <li key={row.id} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 px-4 py-3">
                <span className="text-2xl font-bold" aria-label={`Rank ${row.rank}`}>{row.rank}</span>
                <span className="min-w-0"><Link href={`/admin/students/${row.id}`} className={`${LINK} font-semibold break-words`}>{row.full_name}</Link><span className="block text-muted-foreground">Section {row.section}, {row.admission_no}, {row.score}%</span></span>
                {row.certificate ? <Link href={`/admin/students/certificates/${row.certificate}`} className={LINK}>Certificate made</Link> : (
                  <label className="flex items-center gap-2"><input type="checkbox" aria-label={`Make a certificate for ${row.full_name}`} checked={!left.has(row.id)} onChange={(event) => setLeft((now) => { const next = new Set(now); if (event.target.checked) next.delete(row.id); else next.add(row.id); return next })} className="size-5 accent-primary" />Certificate</label>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Message message={message} />
      {open.length > 0 ? <Button disabled={pending || !chosen.length}>{pending ? 'Making…' : chosen.length === 1 ? 'Make 1 merit certificate' : `Make ${chosen.length} merit certificates`}</Button> : <p>All merit students of {name} have their certificates.</p>}
    </form>
  )
}
