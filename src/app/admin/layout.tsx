import Link from 'next/link'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { getSchoolName, getSession } from '@/lib/session'
import { AdminNav } from './admin-nav'

const LINKS = [
  { href: '/admin/admissions', label: 'Admissions', roles: ['super_admin', 'accountant'] },
  { href: '/admin/students', label: 'Students', roles: ['super_admin', 'accountant'] },
  { href: '/admin/classes', label: 'Classes', roles: ['super_admin'] },
  { href: '/admin/website', label: 'Website', roles: ['super_admin'] },
  { href: '/admin/staff', label: 'Staff', roles: ['super_admin'] },
  { href: '/admin/settings/internet', label: 'Internet gateway', roles: ['super_admin'] },
]

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (session?.role !== 'super_admin' && session?.role !== 'accountant') redirect('/portal')
  if (session.mustChangePassword) redirect('/portal/password')
  const role = session.role
  return (
    <>
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 pt-2 sm:px-6">
          <p className="truncate text-xl font-bold [font-stretch:115%]">{await getSchoolName()}</p>
          <form action={signOut} className="flex items-center gap-3">
            <Link href="/portal/password" title="Change your password" className="max-w-28 truncate underline-offset-4 hover:underline sm:max-w-none">{session.name}</Link>
            <Button variant="ghost" size="sm">Sign out</Button>
          </form>
        </div>
        <AdminNav links={LINKS.filter(({ roles }) => roles.includes(role)).map(({ href, label }) => ({ href, label }))} />
      </header>
      {children}
    </>
  )
}
