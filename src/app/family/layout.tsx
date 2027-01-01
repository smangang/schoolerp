import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { ModeSwitch } from '@/components/mode-switch'
import { Button } from '@/components/ui/button'
import { getSchoolName, getSession } from '@/lib/session'
import { getChildren } from './data'
import { FamilyNav } from './family-nav'
import { QuizSender } from './quiz-sender'

export const metadata: Metadata = { title: { default: 'Portal', template: '%s' } }

/** The bar at the top of every screen of parents and students. */
export default async function FamilyLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (session?.role !== 'parent' && session?.role !== 'student') redirect('/portal')
  if (session.mustChangePassword) redirect('/portal/password')
  const family = await getChildren()
  return (
    <>
      <header className="bg-bar text-bar-foreground print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 pt-2 sm:px-6">
          <Link href="/" title="View website" className="truncate text-xl font-bold underline-offset-4 [font-stretch:115%] hover:underline">{await getSchoolName()}</Link>
          <form action={signOut} className="flex items-center gap-1 sm:gap-3">
            <ModeSwitch />
            <Link href="/portal/password" title="Change your password" className="max-w-28 truncate underline-offset-4 hover:underline sm:max-w-none">{session.name}</Link>
            <Button variant="ghost" size="sm">Sign out</Button>
          </form>
        </div>
        <FamilyNav student={session.role === 'student'} family={family.map(({ id, full_name, status }) => ({ id, name: full_name, here: status === 'Active' }))} />
      </header>
      {session.role === 'student' && family[0] && <QuizSender student={family[0].id} />}
      {children}
    </>
  )
}
