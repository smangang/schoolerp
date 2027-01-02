import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { formatDate } from '@/lib/dates'
import { staffNo, STAFF_KIND_LABEL, type Employee } from '@/lib/payroll'
import { getSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { getEmployee } from '../data'

/** The staff record a page is about, and whether it belongs to the reader, who then may not change it. */
export async function openRecord(id: string): Promise<{ person: Employee; own: boolean }> {
  const [person, session] = await Promise.all([isUuid(id) ? getEmployee(id) : null, getSession()])
  if (!person) notFound()
  return { person, own: session?.role !== 'super_admin' && person.profile_id === session?.id }
}

const TABS = [['', 'Details'], ['/salary', 'Salary and payslips']] as const

/** The name and the two halves of a staff record. */
export function RecordFrame({ person, own, tab, photo, children }: { person: Employee; own: boolean; tab: (typeof TABS)[number][0]; photo?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/staff" className="text-primary underline underline-offset-4">Staff records</Link>
      <div className="mt-3 flex items-start justify-between gap-5">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold break-words">{person.full_name}</h1>
          <p className="text-muted-foreground">{staffNo(person.employee_no)}, {person.job_title}, {STAFF_KIND_LABEL[person.kind].toLowerCase()}. {person.left_on ? `Until ${formatDate(person.left_on)}` : `Since ${formatDate(person.joined_on)}`}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo} alt={`Photo of ${person.full_name}`} className="h-28 w-22 shrink-0 rounded-md border object-cover" />}
      </div>
      {own && <p className="mt-4 border-l-4 border-wait bg-card px-4 py-3">This is your own record. Only the super admin changes it.</p>}
      <nav aria-label="Staff record" className="mt-6 mb-8 flex gap-6 border-b">
        {TABS.map(([path, label]) => <Link key={path} href={`/staff/${person.id}${path}`} aria-current={path === tab ? 'page' : undefined} className={cn('-mb-px border-b-3 border-transparent pb-2 font-semibold text-muted-foreground hover:text-foreground', path === tab && 'border-primary text-foreground')}>{label}</Link>)}
      </nav>
      <div className="space-y-12">{children}</div>
    </main>
  )
}
