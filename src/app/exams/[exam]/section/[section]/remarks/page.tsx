import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { outcome, percent } from '@/lib/exams'
import { RemarksForm } from '@/app/exams/remarks-form'
import { saveExamRemarks } from '../../../../actions'
import { canWriteRemarks, getExam, getProgress, getResults } from '../../../../data'

export const metadata: Metadata = { title: 'Report card remarks' }

export default async function ReportRemarksPage({ params }: { params: Promise<{ exam: string; section: string }> }) {
  const { exam: id, section: sectionId } = await params
  const exam = await getExam(id)
  const section = exam && (await getProgress(id)).find(({ section_id }) => section_id === sectionId)
  if (!exam || !section) notFound()
  const back = `/exams/${id}/section/${sectionId}`
  if (exam.results_published || !(await canWriteRemarks(sectionId))) redirect(back)
  const results = await getResults(id, sectionId)
  if (!results) notFound()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <Link href={back} className="text-primary underline underline-offset-4">{section.name}, {exam.name}</Link>
      <h1 className="mt-3 text-3xl font-bold">Report card remarks</h1>
      <p className="mb-6">Printed on the report card, where the student and the parents read them. Without a remark, the card has lines to write on. You can save part of the list and go on later.</p>
      <RemarksForm save={saveExamRemarks.bind(null, id, sectionId)} rows={results.students.map((row) => ({
        id: row.id, full_name: row.full_name, roll_no: row.roll_no, remark: row.remark ?? '',
        score: row.missing ? 'Marks are missing' : [outcome(row), row.maximum > 0 && `${percent(row.total, row.maximum)}%`].filter(Boolean).join(', '),
      }))} />
    </main>
  )
}
