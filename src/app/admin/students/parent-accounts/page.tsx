import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { isUuid } from '@/lib/admission-form'
import { notSignedIn } from '@/lib/class-accounts'
import { getClassOptions } from '@/lib/class-options'
import { getSchoolName } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { readSection } from './data'
import { MakeAccounts } from './make-accounts'

export const metadata: Metadata = { title: 'Parent accounts' }

export default async function ParentAccountsPage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const { section: asked } = await searchParams
  const choices = (await getClassOptions()).flatMap(({ name, sections }) => sections.filter(({ students }) => students).map(({ id, section_name }) => ({ id, name: `${name} ${section_name}` })))
  const section = choices.find(({ id }) => id === asked && isUuid(id)) ?? choices[0]
  const supabase = await createClient()
  const [read, address, school] = await Promise.all([section && readSection(supabase, section.id), supabase.rpc('lasting_address'), getSchoolName()])
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0">
      <style>{'@page { size: A4; margin: 10mm }'}</style>
      <div className="print:hidden">
        <Link href="/admin/students" className="text-primary underline underline-offset-4">All students</Link>
        <h1 className="mt-3 mb-2 text-3xl font-bold">Parent accounts</h1>
        <p className="mb-6 max-w-2xl text-muted-foreground">Makes an account for every parent in a section, from the name and phone number on each student’s record, and a slip to give them.</p>
        {section && (
          <form className="mb-6 flex flex-wrap items-center gap-3">
            <label htmlFor="section">Class</label>
            <Select key={section.id} id="section" name="section" defaultValue={section.id} className="w-56">
              {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </Select>
            <Button variant="outline">Show</Button>
          </form>
        )}
      </div>
      {!section || !read ? <p>Put students into sections first.</p> : (
        <MakeAccounts key={section.id} section={section} school={school} address={(address.data as string | null) ?? ''} plan={read.plan}
          have={read.students.filter(({ accounts }) => accounts.length).length} waiting={notSignedIn(read.students).length} />
      )}
    </main>
  )
}
