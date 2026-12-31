import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { formatDateTime } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { ROLES, type StaffAccount } from './roles'

export const metadata: Metadata = { title: 'Staff' }

export default async function StaffPage() {
  const { data, error } = await (await createClient()).rpc('staff_accounts').returns<StaffAccount[]>()
  if (error) throw new Error(`Reading staff accounts failed: ${error.message}`)
  const staff = data as StaffAccount[]
  const groups = [
    { title: 'Can sign in', people: staff.filter((person) => person.is_active) },
    { title: 'Turned off', people: staff.filter((person) => !person.is_active) },
  ]
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Staff</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/leave" className={buttonVariants({ variant: 'outline' })}>Leave</Link>
          <Link href="/admin/staff/new" className={buttonVariants()}>Add a staff member</Link>
        </div>
      </div>
      <div className="space-y-10">
        {groups.map(({ title, people }) => people.length > 0 && (
          <section key={title}>
            <h2 className="mb-3 text-xl font-bold">{title}</h2>
            <ul className="divide-y rounded-lg border bg-card">
              {people.map((person) => (
                <li key={person.id}>
                  <Link href={`/admin/staff/${person.id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_8rem_14rem] sm:items-center">
                    <span className="min-w-0"><span className="block font-semibold break-words">{person.full_name}</span><span className="block break-all text-muted-foreground">{person.email}</span></span>
                    <span>{ROLES[person.role].label}</span>
                    <span className={cn('sm:text-right', person.last_sign_in_at ? 'text-muted-foreground' : 'text-wait')}>
                      {person.last_sign_in_at ? `Signed in ${formatDateTime(person.last_sign_in_at)}` : 'Has not signed in yet'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  )
}
