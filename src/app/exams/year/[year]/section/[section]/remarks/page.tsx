import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { canWriteRemarks } from '@/app/exams/data'
import { RemarksForm } from '@/app/exams/remarks-form'
import { yearOutcome } from '@/lib/year-report'
import { saveYearRemarks } from '../../../../actions'
import { getYearReport, getYearResults, getYearSections } from '../../../../data'

export const metadata: Metadata = { title: 'Report card remarks' }

export default async function YearRemarksPage({ params }: { params: Promise<{ year: string; section: string }> }) {
  const { year: id, section: sectionId } = await params
  const year = await getYearReport(id)
  const section = year?.report && (await getYearSections(id)).find(({ section_id }) => section_id === sectionId)
  if (!year?.report || !section) notFound()
  const back = `/exams/year/${id}/section/${sectionId}`
  if (year.report.published_at || !(await canWriteRemarks(sectionId))) redirect(back)
  const results = await getYearResults(id, sectionId)
  if (!results) notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <Link href={back} className="text-primary underline underline-offset-4">{section.name}, year {year.name}</Link>
      <h1 className="mt-3 text-3xl font-bold">Remarks and activities for the year</h1>
      <p className="mb-6">Printed on the year report card, where the student and the parents read them. Without a remark, the card has lines to write on. You can save part of the list and go on later.{results.rules.activities.length > 0 && ` Grades go from ${results.rules.scale.join(', ')}, the best first.`}</p>
      <RemarksForm save={saveYearRemarks.bind(null, id, sectionId)} areas={results.rules.activities} scale={results.rules.scale} rows={results.students.map((row) => ({
        id: row.id, full_name: row.full_name, roll_no: row.roll_no, remark: row.remark ?? '', activities: row.activities,
        score: row.missing ? 'Marks are missing' : [yearOutcome(row), results.rules.show_total && row.score !== null && `${row.score}%`].filter(Boolean).join(', '),
      }))} />
    </main>
  )
}
