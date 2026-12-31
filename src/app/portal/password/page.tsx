import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { EntryShell } from '@/components/entry-shell'
import { getSchoolName, getSession } from '@/lib/session'
import { signInName } from '@/lib/sign-in'
import { PasswordForm } from './password-form'

export const metadata: Metadata = { title: 'Change password' }

export default async function PasswordPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!session.role) redirect('/portal')
  return (
    <EntryShell school={await getSchoolName()} title={session.mustChangePassword ? 'Choose your own password' : 'Change your password'}>
      {session.mustChangePassword && <p className="mb-6 text-muted-foreground">The one you were given is temporary. After this, only you know your password.</p>}
      <PasswordForm name={signInName(session.email)} temporary={session.mustChangePassword} />
      <form action={signOut} className="mt-6">
        <button className="text-primary underline underline-offset-4">Sign out</button>
      </form>
    </EntryShell>
  )
}
