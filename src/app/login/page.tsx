import { redirect } from 'next/navigation'
import { EntryShell } from '@/components/entry-shell'
import { getSchoolName, getSession } from '@/lib/session'
import { anonKey } from '@/lib/supabase/server'
import { LoginForm } from './login-form'

export default async function LoginPage() {
  if (await getSession()) redirect('/portal')
  return (
    <EntryShell school={await getSchoolName()} title="Sign in">
      <LoginForm anonKey={anonKey()} />
    </EntryShell>
  )
}
