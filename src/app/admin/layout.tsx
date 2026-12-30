import { redirect } from 'next/navigation'
import { signOut } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { getSchoolName, getSession } from '@/lib/session'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (session?.role !== 'super_admin') redirect('/')
  return (
    <>
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <p className="truncate text-xl font-bold [font-stretch:115%]">{await getSchoolName()}</p>
          <form action={signOut} className="flex items-center gap-3">
            <span className="hidden sm:inline">{session.name}</span>
            <Button variant="ghost" size="sm">Sign out</Button>
          </form>
        </div>
      </header>
      {children}
    </>
  )
}
