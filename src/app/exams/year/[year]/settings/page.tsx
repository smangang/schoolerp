import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSigning } from '@/app/admin/students/certificates/data'
import { getSession } from '@/lib/session'
import { getYearReport, getYearRules } from '../../data'
import { YearSettingsForm } from './year-settings'

export const metadata: Metadata = { title: 'Year report settings' }

export default async function YearSettingsPage({ params }: { params: Promise<{ year: string }> }) {
  const [session, year] = await Promise.all([getSession(), params.then(({ year }) => getYearReport(year))])
  if (!year) notFound()
  if (session?.role !== 'super_admin' || year.report?.published_at || !year.exams.length) redirect(`/exams/year/${year.id}`)
  const [rules, { signatures }] = await Promise.all([getYearRules(year.id), getSigning()])
  if (!rules) notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/year/${year.id}`} className="text-primary underline underline-offset-4">Year report cards</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Year report of {year.name}</h1>
      <YearSettingsForm year={year.id} exams={year.exams} rules={rules} signed={year.report?.signed ?? Boolean(signatures.principal)} canSign={Boolean(signatures.principal)} />
    </main>
  )
}
