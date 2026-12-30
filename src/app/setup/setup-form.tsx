'use client'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createSuperAdmin } from './actions'

export function SetupForm() {
  const [state, action, pending] = useActionState(createSuperAdmin, { error: null })
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="school">School name</Label>
        <Input id="school" name="school" maxLength={200} defaultValue={state.values?.school} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" autoComplete="name" maxLength={200} defaultValue={state.values?.name} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="username" defaultValue={state.values?.email} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} aria-describedby="password-hint" required />
        <p id="password-hint" className="text-base text-muted-foreground">At least 10 characters.</p>
      </div>
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
      <Button disabled={pending} className="w-full">{pending ? 'Creating account…' : 'Create account'}</Button>
    </form>
  )
}
