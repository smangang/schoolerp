import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { EntryShell } from '@/components/entry-shell'
import { Button } from '@/components/ui/button'
import { getSchoolName, getSession } from '@/lib/session'

export const metadata: Metadata = { title: 'Portal' }

/** Sends each person to the screens for their role. */
export default async function PortalPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role && session.mustChangePassword) redirect('/portal/password')
  if (session.role === 'super_admin' || session.role === 'accountant') redirect('/admin/admissions')
  if (session.role === 'teacher') redirect('/attendance')
  if (session.role === 'parent') redirect('/family')
  return (
    <EntryShell school={await getSchoolName()} title={`Signed in as ${session.name}`}>
      <p className="mb-6">
        {session.role
          ? 'Your account works. There are no screens for your role yet.'
          : 'This account is not active. Ask the school office to turn it on.'}
      </p>
      <form action={signOut} className="flex flex-wrap items-center gap-4">
        <Button variant="outline">Sign out</Button>
        {session.role && <Link href="/portal/password" className="text-primary underline underline-offset-4">Change password</Link>}
      </form>
    </EntryShell>
  )
}
