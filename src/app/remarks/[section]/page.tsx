import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSection } from '@/app/attendance/section'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Remarks' }

export default async function SectionRemarksPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  const name = await getSection(section)
  if (!name) notFound()
  const { data, error } = await (await createClient()).from('students').select('id, full_name, roll_no, student_remarks(count)').eq('section_id', section).eq('status', 'Active')
    .order('roll_no', { nullsFirst: false }).order('full_name').order('id').returns<{ id: string; full_name: string; roll_no: number | null; student_remarks: { count: number }[] }[]>()
  if (error) throw new Error(`Reading students failed: ${error.message}`)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/remarks" className="text-primary underline underline-offset-4">All classes</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">{name}</h1>
      {data.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {data.map(({ id, full_name, roll_no, student_remarks: [{ count }] }) => (
            <li key={id}>
              <Link href={`/remarks/student/${id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted">
                <span className="flex min-w-0 gap-2"><span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">{roll_no}</span><span className="min-w-0 font-semibold break-words">{full_name}</span></span>
                {count > 0 && <span className="shrink-0 text-muted-foreground">{count === 1 ? '1 remark' : `${count} remarks`}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">There are no students to show in this section.</p>}
    </main>
  )
}
