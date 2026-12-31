import type { Metadata } from 'next'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { isUuid } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import { searchFilter } from '@/lib/search'
import { STUDENT_STATUS_LABEL, STUDENT_STATUSES } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Students' }
const PAGE_SIZE = 50

interface Row {
  id: string
  full_name: string
  admission_no: string
  roll_no: number | null
  guardian_name: string | null
  guardian_phone: string | null
  classes: { name: string }
  sections: { section_name: string } | null
}

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '')
  const status = STUDENT_STATUSES.find((known) => known === one('status')) ?? 'Active'
  const search = one('q').trim().slice(0, 100)
  const place = one('place')
  const [classId, sectionId = ''] = place.split('|')
  const page = Math.min(Math.max(1, Math.trunc(Number(one('page'))) || 1), 10_000)

  let query = (await createClient())
    .from('students')
    .select('id, full_name, admission_no, roll_no, guardian_name, guardian_phone, classes!inner(name, sort_order), sections(section_name)', { count: 'exact' })
    .eq('status', status)
    // Ordering by a class needs its column in the list above.
    .order('classes(sort_order)').order('sections(section_name)').order('roll_no').order('full_name').order('id')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  if (isUuid(classId)) query = query.eq('class_id', classId)
  if (sectionId === 'none') query = query.is('section_id', null)
  else if (isUuid(sectionId)) query = query.eq('section_id', sectionId)
  const filter = searchFilter(['full_name', 'admission_no', 'guardian_name', 'guardian_phone'], search)
  if (filter) query = query.or(filter)
  const [classes, { data, count, error }] = await Promise.all([getClassOptions(), query.returns<Row[]>()])
  // Asking for a page past the end is an error to PostgREST and an empty list to people.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading students failed: ${error.message}`)
  const rows = data ?? []
  const pages = Math.ceil((count ?? 0) / PAGE_SIZE)
  const filtered = Boolean(search || place || status !== 'Active' || page > 1)
  const pageLink = (to: number) => `/admin/students?${new URLSearchParams({ q: search, place, status, page: String(to) })}`

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Students</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/students/id-cards" className={buttonVariants({ variant: 'outline' })}>ID cards</Link>
          <Link href="/admin/students/certificates" className={buttonVariants({ variant: 'outline' })}>Certificates</Link>
          <Link href="/admin/students/parent-accounts" className={buttonVariants({ variant: 'outline' })}>Parent accounts</Link>
          <Link href="/admin/students/import" className={buttonVariants({ variant: 'outline' })}>Import from Excel</Link>
          <Link href="/admin/students/new" className={buttonVariants()}>Add a student</Link>
        </div>
      </div>
      <form role="search" className="mb-6 grid gap-3 sm:grid-cols-[1fr_12rem_11rem_auto]">
        <Input name="q" type="search" defaultValue={search} aria-label="Search by name, admission number or phone" placeholder="Name, admission number or phone" maxLength={100} />
        <Select name="place" aria-label="Class" defaultValue={place}>
          <option value="">All classes</option>
          <option value="|none">No section yet</option>
          {classes.map((option) => (
            <optgroup key={option.id} label={option.name}>
              <option value={option.id}>All of {option.name}</option>
              {option.sections.map((section) => <option key={section.id} value={`${option.id}|${section.id}`}>{option.name} {section.section_name}</option>)}
              <option value={`${option.id}|none`}>{option.name}, no section</option>
            </optgroup>
          ))}
        </Select>
        <Select name="status" aria-label="Status" defaultValue={status}>
          {STUDENT_STATUSES.map((value) => <option key={value} value={value}>{STUDENT_STATUS_LABEL[value]}</option>)}
        </Select>
        <Button variant="outline">Show</Button>
      </form>

      {rows.length ? (
        <>
          <p className="mb-2 text-muted-foreground">{count === 1 ? '1 student' : `${count} students`}</p>
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/admin/students/${row.id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_10rem_1fr] sm:items-center">
                  <span className="min-w-0"><span className="block font-semibold break-words">{row.full_name}</span><span className="text-muted-foreground">{row.admission_no}</span></span>
                  <span>{row.classes.name} {row.sections?.section_name}{row.roll_no && <span className="block text-muted-foreground">Roll no. {row.roll_no}</span>}</span>
                  <span className="min-w-0"><span className="block break-words">{row.guardian_name}</span><span className="tabular-nums">{row.guardian_phone}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {filtered ? 'Nobody matches. Try another class, status or search.' : 'Add students one at a time, or bring in your whole list from Excel.'}
        </p>
      )}
      {(pages > 1 || page > 1) && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
          {page > 1 ? <Link href={pageLink(page - 1)} className="text-primary underline underline-offset-4">Previous</Link> : <span />}
          <span>Page {page} of {Math.max(pages, 1)}</span>
          {page < pages ? <Link href={pageLink(page + 1)} className="text-primary underline underline-offset-4">Next</Link> : <span />}
        </nav>
      )}
    </main>
  )
}
