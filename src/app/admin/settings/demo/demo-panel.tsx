'use client'
import Link from 'next/link'
import { useState } from 'react'
import { CopyButton } from '@/components/copy-button'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { clearDemo, loadDemo, newDemoPassword, type DemoOutcome } from './actions'

interface Props {
  since: string | null
  guests: { id: string; name: string }[]
  accounts: { id: string; name: string; role: string; signIn: string }[]
}

const LINK = 'text-primary underline underline-offset-4'
const ROLES: Record<string, string> = { teacher: 'Teachers', accountant: 'Office', hr: 'HR', parent: 'Parents', student: 'Students' }
const ADDED = [
  ['People', '40 students in 4 sections, 5 teachers, an accountant, an HR officer, 3 staff without a sign-in, 4 parents and 2 student accounts'],
  ['School days', 'timetable, a month of attendance, leave, a substitute, holidays and a parent-teacher meeting'],
  ['Teaching', 'homework, practice quizzes, remarks, an exam with results, a coming exam and a year report'],
  ['Money', 'fee amounts, bills paid, part paid and overdue, receipts, an online payment, expenses, and a paid month of salaries'],
  ['Office', 'admission applications at every stage, certificates and WhatsApp messages that are not really sent'],
  ['Website', 'notices, events and an album, and the school details that are still empty'],
]

export function DemoPanel({ since, guests, accounts }: Props) {
  const { message, pending, run } = useAction()
  const [doing, setDoing] = useState('')
  const [password, setPassword] = useState<string | null>(null)
  const [guestsToo, setGuestsToo] = useState(false)

  const start = (name: string, action: () => Promise<DemoOutcome>) => {
    setDoing(name)
    let shown: string | null = null
    run(async () => {
      const outcome = await action()
      shown = outcome.password ?? null
      return outcome
    }, () => setPassword(shown))
  }
  const remove = () => {
    if (confirm(`Remove all demo data, with everything entered for it?${guests.length ? ` This also removes ${guests.length === 1 ? guests[0].name : `the ${guests.length} students you added to the demo classes`}.` : ''} This cannot be undone.`)) start('remove', () => clearDemo(guestsToo ? guests.map(({ id }) => id) : []))
  }

  if (!since) return (
    <div className="space-y-6">
      <section aria-labelledby="adds">
        <h2 id="adds" className="mb-3 text-xl font-bold">What is added</h2>
        <dl className="divide-y rounded-lg border bg-card">
          {ADDED.map(([name, what]) => <div key={name} className="px-4 py-3 sm:grid sm:grid-cols-[8rem_1fr]"><dt className="font-semibold">{name}</dt><dd className="text-muted-foreground">{what}</dd></div>)}
        </dl>
      </section>
      <section aria-labelledby="before" className="border-l-4 border-wait bg-card px-4 py-3">
        <h2 id="before" className="font-bold">Before you add it</h2>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>Visitors see the demo notices, events and pictures on your public website.</li>
          <li>Fee totals and reports include the demo students until you remove them.</li>
          <li>Demo receipts, certificates and expenses take the next numbers. Enter real ones only after removing the demo data, or there will be a gap in your numbers.</li>
          <li><Link href="/admin/settings/backups" className={LINK}>Make a backup</Link> first if the portal holds real records.</li>
        </ul>
      </section>
      <Button disabled={pending} onClick={() => start('load', loadDemo)}>{pending ? 'Adding…' : 'Add demo data'}</Button>
      <Message message={message} />
    </div>
  )

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <p className="border-l-4 border-wait bg-card px-4 py-3">Demo data is in the portal since {since}. Remove it before you enter real fees, certificates or expenses.</p>
        {message && doing !== 'remove' && <Message message={message} />}
      </div>

      <section aria-labelledby="accounts">
        <h2 id="accounts" className="text-xl font-bold">Sign in as someone else</h2>
        <p className="mt-1 mb-4 text-muted-foreground">Use a private browser window, so that you stay signed in here. All demo accounts have the same password.</p>
        {password ? (
          <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg bg-bar px-5 py-4 text-bar-foreground">
            <div><p>Password, shown only now</p><p data-testid="password" className="text-2xl font-bold tracking-wide break-words">{password}</p></div>
            <CopyButton text={password} label="Copy password" className="text-foreground" />
          </div>
        ) : <Button variant="outline" className="mb-4" disabled={pending} onClick={() => start('password', newDemoPassword)}>{pending && doing === 'password' ? 'Setting…' : 'Set a new password'}</Button>}
        <div className="divide-y rounded-lg border bg-card">
          {Object.entries(ROLES).map(([role, title]) => (
            <div key={role} className="px-4 py-3 sm:grid sm:grid-cols-[7rem_1fr]">
              <h3 className="font-semibold">{title}</h3>
              <ul className="space-y-1">
                {accounts.filter((account) => account.role === role).map(({ id, name, signIn }) => <li key={id} className="flex flex-wrap justify-between gap-x-6"><span>{name}</span><span className="break-all text-muted-foreground">{signIn}</span></li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="remove" className="space-y-4">
        <h2 id="remove" className="text-xl font-bold">Remove the demo data</h2>
        <p>This removes the demo classes, students, people and website entries, with everything entered for them or by them, such as homework, fees and marks. Your own students, staff and records stay.</p>
        {guests.length > 0 && (
          <div className="border-l-4 border-closed bg-card px-4 py-3">
            <p className="font-semibold">You added {guests.length === 1 ? 'this student' : 'these students'} to a demo class:</p>
            <ul className="my-2 list-disc pl-5">{guests.map(({ id, name }) => <li key={id}><Link href={`/admin/students/${id}`} className={LINK}>{name}</Link></li>)}</ul>
            <p className="mb-2">Move real students to one of your own classes first.</p>
            <label className="flex items-start gap-3 font-semibold"><input type="checkbox" checked={guestsToo} onChange={(event) => setGuestsToo(event.target.checked)} className="mt-1 size-5 accent-primary" />{guests.length === 1 ? 'This was only a test. Remove this student too.' : 'These were only tests. Remove them too.'}</label>
          </div>
        )}
        <Button variant="destructive" disabled={pending || (guests.length > 0 && !guestsToo)} onClick={remove}>{pending && doing === 'remove' ? 'Removing…' : 'Remove demo data'}</Button>
        {doing === 'remove' && <Message message={message} />}
      </section>
    </div>
  )
}
