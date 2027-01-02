import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { CERTIFICATE_LABEL, CERTIFICATE_TYPES, type CertificateType } from '@/lib/certificates'
import { isUuid } from '@/lib/admission-form'
import { formatDate } from '@/lib/dates'
import { searchFilter } from '@/lib/search'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Certificates' }
const PAGE_SIZE = 50

interface Row { id: string; type: CertificateType; serial_no: string; issued_date: string; cancelled_at: string | null; name: string; class_name: string; event: string | null; award: string | null; signatures: unknown }

/** Every certificate given, newest first. */
export default async function CertificatesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '')
  const search = one('q').trim().slice(0, 100)
  const type = CERTIFICATE_TYPES.find((known) => known === one('type')) ?? ''
  const batch = isUuid(one('batch')) ? one('batch') : ''
  const page = Math.min(Math.max(1, Math.trunc(Number(one('page'))) || 1), 10_000)
  let query = (await createClient()).from('certificates')
    .select('id, type, serial_no, issued_date, cancelled_at, name:details->>name, class_name:details->>class_name, event:details->fields->>event, award:details->fields->>award, signatures', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id').range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  if (batch) query = query.eq('batch', batch)
  if (type) query = query.eq('type', type)
  const filter = searchFilter(['serial_no', 'details->>name', 'details->>admission_no', 'details->fields->>event'], search)
  if (filter) query = query.or(filter)
  const { data, count, error } = await query.returns<Row[]>()
  // Asking for a page past the end is an error to PostgREST and an empty list to people.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading certificates failed: ${error.message}`)
  const rows = data ?? []
  const pageLink = (to: number) => `/admin/students/certificates?${new URLSearchParams({ q: search, type, ...(batch && { batch }), page: String(to) })}`
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/students" className="text-primary underline underline-offset-4">All students</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Certificates</h1>
      <p className="mb-5 text-muted-foreground">To make one for a single student, open the student’s record.</p>
      <div className="mb-6 flex flex-wrap gap-3">
        <Link href="/admin/students/certificates/event" className={buttonVariants({ variant: 'outline' })}>Certificates for an event</Link>
        <Link href="/admin/students/merit" className={buttonVariants({ variant: 'outline' })}>Merit students</Link>
        <Link href="/admin/students/certificates/signatures" className={buttonVariants({ variant: 'outline' })}>Signatures</Link>
      </div>
      {batch && rows.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-l-4 border-open bg-card px-4 py-3">
          <p>{count === 1 ? '1 certificate was' : `${count} certificates were`} made together. <Link href="/admin/students/certificates" className="text-primary underline underline-offset-4">Show all certificates</Link></p>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {rows[0].signatures != null && <a href={`/admin/students/certificates/pdf?batch=${batch}&signatures=off`} target="_blank" className="text-primary underline underline-offset-4">Print without signatures</a>}
            <a href={`/admin/students/certificates/pdf?batch=${batch}`} target="_blank" className={buttonVariants()}>Print {count === 1 ? 'it' : `all ${count}`}</a>
          </span>
        </div>
      )}
      <form role="search" className="mb-6 grid gap-3 sm:grid-cols-[1fr_16rem_auto]">
        <Input name="q" type="search" defaultValue={search} aria-label="Search by name, admission number or certificate number" placeholder="Name, admission or certificate number" maxLength={100} />
        <Select name="type" aria-label="Kind" defaultValue={type}>
          <option value="">All kinds</option>
          {CERTIFICATE_TYPES.map((value) => <option key={value} value={value}>{CERTIFICATE_LABEL[value]}</option>)}
        </Select>
        <Button variant="outline">Show</Button>
      </form>
      {rows.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/admin/students/certificates/${row.id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_1fr_11rem] sm:items-center">
                <span className="min-w-0"><span className="block font-semibold break-words">{row.name}</span><span className="text-muted-foreground">{row.class_name}</span></span>
                <span>{CERTIFICATE_LABEL[row.type]}<span className="block text-muted-foreground">{row.serial_no}</span>{row.event && <span className="block break-words text-muted-foreground">{row.award}, {row.event}</span>}</span>
                <span>{formatDate(row.issued_date)}{row.cancelled_at && <span className="block text-destructive">Cancelled</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{search || type || batch || page > 1 ? 'No certificate matches.' : 'No certificates yet.'}</p>}
      <Pager page={page} size={PAGE_SIZE} total={count ?? 0} href={pageLink} />
    </main>
  )
}
