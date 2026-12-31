import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { notSignedIn } from '@/lib/class-accounts'
import { getClassOptions } from '@/lib/class-options'
import { getSchoolName } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { readSection, readStudents } from './data'
import { ParentPlan } from './parent-plan'
import type { SlipPlace } from './slips'
import { StudentPlan } from './student-plan'

export const metadata: Metadata = { title: 'Sign-in accounts' }

async function Parents(place: SlipPlace) {
  const { students, plan } = await readSection(await createClient(), place.section.id)
  return <ParentPlan {...place} plan={plan} have={students.filter(({ accounts }) => accounts.length).length} waiting={notSignedIn(students).length} />
}

async function Students(place: SlipPlace) {
  const students = await readStudents(await createClient(), place.section.id)
  const having = students.filter(({ account }) => account)
  return <StudentPlan {...place} make={students.filter(({ account }) => !account)} have={having.length} waiting={having.filter(({ last_sign_in_at }) => !last_sign_in_at).length} />
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams
  const forStudents = query.for === 'students'
  const choices = (await getClassOptions()).flatMap(({ name, sections }) => sections.filter(({ students }) => students).map(({ id, section_name }) => ({ id, name: `${name} ${section_name}` })))
  const section = choices.find(({ id }) => id === query.section) ?? choices[0]
  const [address, school] = await Promise.all([(await createClient()).rpc('lasting_address'), getSchoolName()])
  const place = section && { section, school, address: (address.data as string | null) ?? '' }
  const tab = 'rounded-md px-4 py-2 font-semibold'
  // Plain links, so that the browser asks before slips that are not printed are lost.
  const href = (who: string) => `/admin/students/accounts?for=${who}${section ? `&section=${section.id}` : ''}`
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <style>{'@page { size: A4; margin: 10mm }'}</style>
      <div className="print:hidden">
        <Link href="/admin/students" className="text-primary underline underline-offset-4">All students</Link>
        <h1 className="mt-3 mb-4 text-3xl font-bold">Sign-in accounts</h1>
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-4">
          <nav aria-label="Accounts for" className="flex rounded-lg border bg-card p-1">
            <a href={href('parents')} aria-current={forStudents ? undefined : 'page'} className={cn(tab, !forStudents && 'bg-primary text-primary-foreground')}>Parents</a>
            <a href={href('students')} aria-current={forStudents ? 'page' : undefined} className={cn(tab, forStudents && 'bg-primary text-primary-foreground')}>Students</a>
          </nav>
          {section && (
            <form className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="for" value={forStudents ? 'students' : 'parents'} />
              <label htmlFor="section">Class</label>
              <Select key={section.id} id="section" name="section" defaultValue={section.id} className="w-56">
                {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </Select>
              <Button variant="outline">Show</Button>
            </form>
          )}
        </div>
        <p className="mb-6 max-w-2xl text-muted-foreground">
          {forStudents ? 'Makes an account for every student in a section, with a slip to give them. They sign in with their admission number and do not see fees.'
            : 'Makes an account for every parent in a section, from the name and phone number on each student’s record, and a slip to give them.'}
        </p>
      </div>
      {!place ? <p>Put students into sections first.</p> : forStudents ? <Students key={`students ${section.id}`} {...place} /> : <Parents key={section.id} {...place} />}
    </main>
  )
}
