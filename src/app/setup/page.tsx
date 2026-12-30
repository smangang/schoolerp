import { redirect } from 'next/navigation'
import { EntryShell } from '@/components/entry-shell'
import { createClient } from '@/lib/supabase/server'
import { SetupForm } from './setup-form'

export default async function SetupPage() {
  const { data: needsSetup } = await (await createClient()).rpc('needs_setup')
  if (!needsSetup) redirect('/login')
  return (
    <EntryShell school="Set up your school" title="Create the super admin account">
      <p className="mb-6 text-muted-foreground">
        This account controls internet access and all other settings. This page closes once it exists.
      </p>
      <SetupForm />
    </EntryShell>
  )
}
