import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { paperName, type MarkStatus } from '@/lib/exams'
import { createClient } from '@/lib/supabase/server'
import { getExam, getPapers, getProgress } from '../../../../../data'
import { MarksForm } from './marks-form'

export const metadata: Metadata = { title: 'Enter marks' }

export interface SheetRow {
  id: string
  full_name: string
  roll_no: number | null
  status: MarkStatus | null
  marks: number | null
}

export default async function MarksPage({ params }: { params: Promise<{ exam: string; section: string; subject: string }> }) {
  const { exam: id, section: sectionId, subject } = await params
  const exam = await getExam(id)
  const section = exam && (await getProgress(id)).find(({ section_id }) => section_id === sectionId)
  if (!exam || !section) notFound()
  const place = section.papers.findIndex(({ subject_id }) => subject_id === subject)
  if (place < 0) notFound()
  const back = `/exams/${id}/section/${sectionId}`
  if (exam.results_published || !section.papers[place].can_enter) redirect(back)
  const [sheet, papers] = await Promise.all([
    (await createClient()).rpc('marks_sheet', { target_exam: id, target_subject: subject, target_section: sectionId }),
    getPapers(id, section.class_id),
  ])
  if (sheet.error) throw new Error(`Reading a mark sheet failed: ${sheet.error.message}`)
  const maximum = papers.find(({ subject_id }) => subject_id === subject)!.max_marks
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <Link href={back} className="text-primary underline underline-offset-4">{section.name}, {exam.name}</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{paperName(section.papers[place])}</h1>
      <p className="mb-4">Marks out of <strong>{maximum}</strong> for {section.name}</p>
      <p className="mb-6 text-muted-foreground">Choose Exempt for a student who does not take this subject. It then does not count in the total. You can save part of the list and go on later.</p>
      <MarksForm key={`${sectionId} ${subject} ${maximum}`} exam={id} section={sectionId} subject={subject} maximum={maximum} rows={sheet.data as SheetRow[]} />
    </main>
  )
}
