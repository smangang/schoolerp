import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/pager'
import { formatDate, today } from '@/lib/dates'
import { address, readPage, span, type Query } from '@/lib/paging'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Remarks' }
const RECENT = 10

interface Recent { id: string; body: string; shared: boolean; created_at: string; students: { id: string; full_name: string }; profiles: { full_name: string } | null }

/** The sections to choose a student from, and what was written last. Row-level security keeps teachers to their own students. */
export default async function RemarksPage({ searchParams }: { searchParams: Promise<Query> }) {
  const page = readPage(await searchParams)
  const supabase = await createClient()
  const [overview, recent] = await Promise.all([
    supabase.rpc('attendance_overview', { day: today() }),
    supabase.from('student_remarks').select('id, body, shared, created_at, students!inner(id, full_name), profiles(full_name)', { count: 'exact' }).order('created_at', { ascending: false }).order('id').range(...span(page, RECENT)).returns<Recent[]>(),
  ])
  const error = overview.error ?? (recent.error?.code === 'PGRST103' ? null : recent.error)
  if (error) throw new Error(`Reading remarks failed: ${error.message}`)
  const sections = (overview.data as { section_id: string; class_name: string; section_name: string; students: number }[]).filter(({ students }) => students)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Remarks</h1>
      {sections.length ? (
        <>
          <p className="mb-4">Choose a class, then the student to write about.</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {sections.map((row) => <li key={row.section_id}><Link href={`/remarks/${row.section_id}`} className="block rounded-lg border bg-card px-4 py-3 text-lg font-semibold break-words hover:bg-muted">{row.class_name} {row.section_name}</Link></li>)}
          </ul>
        </>
      ) : <p className="mt-4 rounded-lg border border-dashed border-input p-6 text-muted-foreground">You have no students yet. Ask the super admin to make you a class teacher or give you a subject.</p>}
      {(recent.count ?? 0) > 0 && (
        <section aria-labelledby="recent" className="mt-10">
          <h2 id="recent" className="mb-3 text-xl font-bold">Written last</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {(recent.data ?? []).map((row) => (
              <li key={row.id} className="px-5 py-4">
                <Link href={`/remarks/student/${row.students.id}`} className="font-semibold break-words text-primary underline underline-offset-4">{row.students.full_name}</Link>
                <p className="line-clamp-3 break-words">{row.body}</p>
                <p className="text-muted-foreground">{row.profiles?.full_name}, {formatDate(row.created_at)}. {row.shared ? 'Shared with the family' : 'School only'}</p>
              </li>
            ))}
          </ul>
          <Pager page={page} size={RECENT} total={recent.count ?? 0} href={(to) => `${address('/remarks', { page: to })}#recent`} />
        </section>
      )}
    </main>
  )
}
