'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signInEmails } from '@/lib/sign-in'
import { createClient } from '@/lib/supabase/client'

export function LoginForm({ anonKey }: { anonKey: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(null)
    const client = createClient(anonKey)
    let status: number | undefined = 400
    for (const email of signInEmails(String(form.get('email')))) {
      const { error } = await client.auth.signInWithPassword({ email, password: String(form.get('password')) })
      if (!error) return window.location.assign('/portal')
      status = error.status
      if (status !== 400) break
    }
    setPending(false)
    setError(
      status === 400
        ? 'That name and password do not match an account.'
        : status === 429
          ? 'Too many attempts. Wait five minutes and try again.'
          : 'The school server did not answer. Try again in a moment.',
    )
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Mobile number, admission number or email</Label>
        <Input id="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <Button disabled={pending} className="w-full">{pending ? 'Signing in…' : 'Sign in'}</Button>
      <p className="text-muted-foreground">Forgotten your password? The school office can give you a new one.</p>
    </form>
  )
}
