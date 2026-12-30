'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Field } from '@/components/field'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { changePassword } from './actions'

export function PasswordForm({ email, temporary }: { email: string; temporary: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setError(null)
      startTransition(async () => {
        const result = await changePassword(form)
        if (result?.error) setError(result.error)
      })
    }}>
      {/* Lets a password manager save the new password under the right name. */}
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <Field id="current" label={temporary ? 'Temporary password' : 'Current password'}><Input id="current" name="current" type="password" autoComplete="current-password" required /></Field>
      <Field id="next" label="New password" hint="At least 10 characters."><Input id="next" name="next" type="password" autoComplete="new-password" minLength={10} maxLength={72} aria-describedby="next-hint" required /></Field>
      <Field id="repeat" label="New password again"><Input id="repeat" name="repeat" type="password" autoComplete="new-password" required /></Field>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Saving…' : 'Save password'}</Button>
        {!temporary && <Link href="/portal" className={buttonVariants({ variant: 'outline' })}>Cancel</Link>}
      </div>
    </form>
  )
}
