'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { createStaff } from '../actions'
import { StaffFields } from '../staff-fields'
import { TemporaryPassword } from '../temporary-password'

export function NewStaffForm() {
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (created) {
    return (
      <div className="space-y-6">
        <TemporaryPassword {...created} />
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setCreated(null)}>Add another</Button>
          <Link href="/admin/staff" className={buttonVariants({ variant: 'outline' })}>Back to staff</Link>
        </div>
      </div>
    )
  }
  return (
    <form className="max-w-xl space-y-6" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setError(null)
      startTransition(async () => {
        const result = await createStaff(form).catch(() => ({ error: 'The school server did not answer. Check the staff list before trying again.', password: undefined }))
        if (result.password) setCreated({ name: String(form.get('full_name')).trim(), email: String(form.get('email')).trim().toLowerCase(), password: result.password })
        else setError(result.error ?? null)
      })
    }}>
      <StaffFields />
      {error && <p role="alert" className="border-l-4 border-closed bg-card px-4 py-3 text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Creating account…' : 'Create account'}</Button>
        <Link href="/admin/staff" className={buttonVariants({ variant: 'outline' })}>Cancel</Link>
      </div>
    </form>
  )
}
