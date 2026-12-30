import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { STATUS_LABEL, STATUSES, type AdmissionStatus } from '@/lib/admission-form'
import { formatDate } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Admissions' }
const PAGE_SIZE = 50

interface Row {
  id: string
  reference_no: string
  applicant_name: string
  parent_name: string
  phone: string
  status: AdmissionStatus
  created_at: string
  classes: { name: string } | null
}

export default async function AdmissionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '')
  const status = STATUSES.find((known) => known === one('status'))
  const search = one('q').trim().slice(0, 100)
  const page = Math.min(Math.max(1, Math.trunc(Number(one('page'))) || 1), 10_000)

  let query = (await createClient())
    .from('admissions')
    .select('id, reference_no, applicant_name, parent_name, phone, status, created_at, classes(name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  if (status) query = query.eq('status', status)
  // These characters have a meaning of their own inside a PostgREST filter.
  const term = search.replace(/[%_*,()"\\:]/g, ' ').trim()
  if (term) query = query.or(['applicant_name', 'parent_name', 'phone', 'reference_no'].map((column) => `${column}.ilike.%${term}%`).join(','))
  const { data, count, error } = await query.returns<Row[]>()
  // Asking for a page past the end is an error to PostgREST and an empty list to people.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading admissions failed: ${error.message}`)
  const rows = data ?? []
  const pages = Math.ceil((count ?? 0) / PAGE_SIZE)

  const href = (changes: { status?: string; page?: number }) => {
    const next = new URLSearchParams()
    const nextStatus = 'status' in changes ? changes.status : status
    if (nextStatus) next.set('status', nextStatus)
    if (search) next.set('q', search)
    if (changes.page && changes.page > 1) next.set('page', String(changes.page))
    return `/admin/admissions${next.size ? `?${next}` : ''}`
  }

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-5 text-3xl font-bold">Admissions</h1>
      <nav aria-label="Filter by status" className="mb-5 flex flex-wrap gap-2">
        {[undefined, ...STATUSES].map((value) => (
          <Link key={value ?? 'all'} href={href({ status: value })} aria-current={value === status ? 'true' : undefined} className={cn('rounded-md border px-3 py-1.5', value === status ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-input bg-card hover:bg-muted')}>
            {value ? STATUS_LABEL[value] : 'All'}
          </Link>
        ))}
      </nav>
      <form className="mb-6 flex max-w-xl gap-3" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        <Input name="q" type="search" defaultValue={search} aria-label="Search by name, phone or reference" placeholder="Name, phone or reference" maxLength={100} />
        <Button variant="outline">Search</Button>
      </form>

      {rows.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/admin/admissions/${row.id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[5rem_1fr_1fr_8rem] sm:items-center">
                <span className="tabular-nums text-muted-foreground">{row.reference_no}</span>
                <span><span className="block font-semibold">{row.applicant_name}</span>{row.classes?.name}</span>
                <span><span className="block">{row.parent_name}</span><span className="tabular-nums">{row.phone}</span></span>
                <span className="sm:text-right"><span className="block font-semibold">{STATUS_LABEL[row.status]}</span><span className="text-base text-muted-foreground">{formatDate(row.created_at)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {status || search || page > 1 ? 'Nothing matches. Try another status or search.' : 'Applications sent from the website appear here.'}
        </p>
      )}
      {(pages > 1 || page > 1) && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="text-primary underline underline-offset-4">Newer</Link> : <span />}
          <span>Page {page} of {Math.max(pages, 1)}</span>
          {page < pages ? <Link href={href({ page: page + 1 })} className="text-primary underline underline-offset-4">Older</Link> : <span />}
        </nav>
      )}
    </main>
  )
}
