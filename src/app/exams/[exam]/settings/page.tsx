import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { getExam } from '../../data'
import { Settings } from './settings'

export const metadata: Metadata = { title: 'Pass mark and grades' }

export default async function SettingsPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: id } = await params
  if ((await getSession())?.role !== 'super_admin') redirect(`/exams/${id}`)
  const exam = await getExam(id)
  if (!exam) notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/${id}`} className="text-primary underline underline-offset-4">{exam.name}</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Pass mark and grades</h1>
      {exam.results_published && <p className="mb-6 border-l-4 border-wait bg-card px-5 py-4">The results are published. Open the marks again to change anything here.</p>}
      <Settings exam={exam} />
    </main>
  )
}
