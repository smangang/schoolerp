import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { EntryShell } from '@/components/entry-shell'
import { Button } from '@/components/ui/button'
import { getSchoolName, getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const session = await getSession()
  if (session?.role === 'super_admin') redirect('/admin/settings/internet')
  if (!session) {
    const { data: needsSetup } = await (await createClient()).rpc('needs_setup')
    redirect(needsSetup ? '/setup' : '/login')
  }
  return (
    <EntryShell school={await getSchoolName()} title={`Signed in as ${session.name}`}>
      <p className="mb-6">
        {session.role
          ? 'Your account works. There are no screens for your role yet.'
          : 'This account is not active. Ask the school office to turn it on.'}
      </p>
      <form action={signOut}>
        <Button variant="outline">Sign out</Button>
      </form>
    </EntryShell>
  )
}
