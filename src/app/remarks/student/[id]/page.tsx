import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pager } from '@/components/pager'
import { isUuid } from '@/lib/admission-form'
import { formatDate } from '@/lib/dates'
import { address, readPage, span, type Query } from '@/lib/paging'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { DeleteRemark, RemarkForm } from './remark-form'

export const metadata: Metadata = { title: 'Remarks' }
const SHOWN = 20

interface Student { full_name: string; section_id: string | null; classes: { name: string }; sections: { section_name: string } | null }
interface Remark { id: string; body: string; shared: boolean; created_at: string; author_id: string; profiles: { full_name: string } | null }

export default async function StudentRemarksPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const page = readPage(await searchParams)
  const { id } = await params
  if (!isUuid(id)) notFound()
  const [session, supabase] = await Promise.all([getSession(), createClient()])
  const [student, remarks] = await Promise.all([
    supabase.from('students').select('full_name, section_id, classes(name), sections(section_name)').eq('id', id).maybeSingle<Student>(),
    supabase.from('student_remarks').select('id, body, shared, created_at, author_id, profiles(full_name)', { count: 'exact' }).eq('student_id', id).order('created_at', { ascending: false }).order('id').range(...span(page, SHOWN)).returns<Remark[]>(),
  ])
  const error = student.error ?? (remarks.error?.code === 'PGRST103' ? null : remarks.error)
  if (error) throw new Error(`Reading remarks failed: ${error.message}`)
  if (!student.data) notFound()
  const { full_name, section_id, classes, sections } = student.data
  const admin = session?.role === 'super_admin'
  const place = [classes.name, sections?.section_name].filter(Boolean).join(' ')
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      {admin ? <Link href={`/admin/students/${id}`} className="text-primary underline underline-offset-4">Student record</Link>
        : <Link href={section_id ? `/remarks/${section_id}` : '/remarks'} className="text-primary underline underline-offset-4">{place}</Link>}
      <h1 className="mt-3 text-3xl font-bold break-words">{full_name}</h1>
      <p className="mb-6 text-lg">{place}</p>
      <RemarkForm student={id} />
      <section aria-labelledby="written" className="mt-10">
        <h2 id="written" className="mb-3 text-xl font-bold">Written so far</h2>
        {remarks.count ? (
          <ul className="space-y-4">
            {(remarks.data ?? []).map((row) => (
              <li key={row.id} className="rounded-lg border bg-card px-5 py-4">
                <p className="break-words whitespace-pre-line">{row.body}</p>
                <p className="mt-2 text-muted-foreground">{row.profiles?.full_name}, {formatDate(row.created_at)}</p>
                <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                  <p className={row.shared ? 'font-semibold text-open' : 'font-semibold'}>{row.shared ? 'Shared with the student and parents' : 'School only'}</p>
                  {(admin || row.author_id === session?.id) && <DeleteRemark id={row.id} />}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted-foreground">No remarks yet.</p>}
        <Pager page={page} size={SHOWN} total={remarks.count ?? 0} href={(to) => `${address(`/remarks/student/${id}`, { page: to })}#written`} />
      </section>
    </main>
  )
}
