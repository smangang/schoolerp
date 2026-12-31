import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getYear } from '@/app/fees/data'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getExams } from '../data'
import { NewExam } from './new-exam'

export const metadata: Metadata = { title: 'Add an exam' }

export default async function NewExamPage() {
  if ((await getSession())?.role !== 'super_admin') redirect('/exams')
  const [{ data, error }, year, exams] = await Promise.all([
    (await createClient()).from('classes').select('id, name, subjects(count)').order('sort_order').order('name').returns<{ id: string; name: string; subjects: { count: number }[] }[]>(),
    getYear(), getExams(),
  ])
  if (error) throw new Error(`Reading classes failed: ${error.message}`)
  const classes = data.filter(({ subjects }) => subjects[0]?.count)
  const without = data.filter((row) => !classes.includes(row))
  const setUp = <Link href="/admin/classes" className="text-primary underline underline-offset-4">Classes</Link>
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/exams" className="text-primary underline underline-offset-4">All exams</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Add an exam{year && ` for ${year.name}`}</h1>
      {!year ? <p>Set the current school year under {setUp} first.</p>
        : !classes.length ? <p>No class has subjects yet. Add them under {setUp} first.</p>
          : <NewExam classes={classes.map(({ id, name }) => ({ id, name }))} pass={exams[0]?.pass_percent ?? 33} without={without.map(({ name }) => name)} />}
    </main>
  )
}
