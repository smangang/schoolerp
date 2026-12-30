'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { resetStaffPassword, setStaffActive, updateStaff, type StaffResult } from '../actions'
import type { StaffAccount } from '../roles'
import { StaffFields } from '../staff-fields'
import { TemporaryPassword } from '../temporary-password'

export function EditStaff({ person, own }: { person: StaffAccount; own: boolean }) {
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [password, setPassword] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const run = (action: () => Promise<StaffResult>, done: string) => {
    setMessage(null)
    setPassword(null)
    startTransition(async () => {
      const result = await action().catch(() => ({ error: 'The school server did not answer. Try again in a moment.', password: undefined }))
      if (result.error) return setMessage({ text: result.error, failed: true })
      if (result.password) setPassword(result.password)
      else setMessage({ text: done, failed: false })
    })
  }

  return (
    <div className="grid gap-x-14 gap-y-10 md:grid-cols-[1fr_20rem]">
      <form className="space-y-6" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        run(() => updateStaff(person.id, form), 'Saved')
      }}>
        <StaffFields person={person} own={own} />
        <Button disabled={pending}>Save changes</Button>
      </form>
      <div className="space-y-8">
        <p role="status" className={message ? (message.failed ? 'border-l-4 border-closed bg-card px-4 py-3 text-destructive' : 'border-l-4 border-open bg-card px-4 py-3 text-open') : 'hidden'}>{message?.text}</p>
        {password && <TemporaryPassword name={person.full_name} email={person.email} password={password} />}
        {own ? (
          <Link href="/portal/password" className={buttonVariants({ variant: 'outline' })}>Change your password</Link>
        ) : (
          <>
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Forgotten password</h2>
              <p className="text-muted-foreground">Creates a new temporary password and signs them out everywhere.</p>
              <Button variant="outline" disabled={pending} onClick={() => {
                if (window.confirm(`Replace the password for ${person.full_name}? The old one stops working at once.`)) run(() => resetStaffPassword(person.id), 'Done')
              }}>Reset password</Button>
            </section>
            <section className="space-y-3">
              <h2 className="text-xl font-bold">{person.is_active ? 'Leaving the school' : 'Account is turned off'}</h2>
              <p className="text-muted-foreground">
                {person.is_active ? 'Turning the account off closes the portal to them. Their past work is kept.' : 'They cannot open any school data. Turn it on to let them back in with the same password.'}
              </p>
              {person.is_active ? (
                <Button variant="destructive" disabled={pending} onClick={() => {
                  if (window.confirm(`Turn off the account for ${person.full_name}?`)) run(() => setStaffActive(person.id, false), 'Account turned off')
                }}>Turn off account</Button>
              ) : (
                <Button disabled={pending} onClick={() => run(() => setStaffActive(person.id, true), 'Account turned on')}>Turn on account</Button>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
