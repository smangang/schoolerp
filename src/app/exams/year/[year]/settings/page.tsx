import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getExams } from '@/app/exams/data'
import { getSession } from '@/lib/session'
import { getYearReport } from '../../data'
import { YearSettingsForm } from './year-settings'

export const metadata: Metadata = { title: 'Year report settings' }

export default async function YearSettingsPage({ params }: { params: Promise<{ year: string }> }) {
  const [session, year, exams] = await Promise.all([getSession(), params.then(({ year }) => getYearReport(year)), getExams()])
  if (!year) notFound()
  if (session?.role !== 'super_admin' || year.report?.published_at || !year.exams.length) redirect(`/exams/year/${year.id}`)
  // The newest exam of the year has the school's own pass mark and grades.
  const start = year.report ?? exams.find(({ id }) => year.exams.some((exam) => exam.id === id))!
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/year/${year.id}`} className="text-primary underline underline-offset-4">Year report cards</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Year report of {year.name}</h1>
      <YearSettingsForm year={year.id} exams={year.exams} start={{ pass_percent: start.pass_percent, show_rank: start.show_rank, grades: start.grades }} />
    </main>
  )
}
