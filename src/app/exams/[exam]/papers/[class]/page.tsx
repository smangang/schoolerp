import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { formatDate } from '@/lib/dates'
import { clock, paperName, type ExamPaper } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getExam, getPapers } from '../../../data'
import { PapersForm } from './papers-form'

export const metadata: Metadata = { title: 'Papers and dates' }

export default async function PapersPage({ params }: { params: Promise<{ exam: string; class: string }> }) {
  const { exam: id, class: classId } = await params
  const exam = await getExam(id)
  if (!exam || !isUuid(classId)) notFound()
  const supabase = await createClient()
  const [session, papers, { data: row }, subjects] = await Promise.all([
    getSession(), getPapers(id, classId),
    supabase.from('classes').select('name').eq('id', classId).maybeSingle(),
    supabase.from('subjects').select('id, name, type').eq('class_id', classId).order('name').order('type').returns<{ id: string; name: string; type: ExamPaper['type'] }[]>(),
  ])
  if (!row) notFound()
  if (subjects.error) throw new Error(`Reading subjects failed: ${subjects.error.message}`)
  const editable = session?.role === 'super_admin' && !exam.results_published
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/${id}`} className="text-primary underline underline-offset-4">{exam.name}</Link>
      <h1 className="mt-3 text-3xl font-bold">{row.name}, papers and dates</h1>
      <p className="mb-6 text-muted-foreground">{exam.term}, {exam.academic_years.name}</p>
      {!subjects.data.length ? <p>This class has no subjects yet. Add them under Classes.</p> : editable ? (
        <PapersForm
          exam={id}
          classId={classId}
          from={exam.academic_years.start_date}
          to={exam.academic_years.end_date}
          rows={subjects.data.map((subject) => {
            const paper = papers.find(({ subject_id }) => subject_id === subject.id)
            return { subject: subject.id, name: paperName(subject), taken: Boolean(paper), max: String(paper?.max_marks ?? papers[0]?.max_marks ?? 100), date: paper?.paper_date ?? '', start: paper?.start_time?.slice(0, 5) ?? '', end: paper?.end_time?.slice(0, 5) ?? '' }
          })}
        />
      ) : papers.length ? (
        <ul className="max-w-3xl divide-y rounded-lg border bg-card">
          {papers.map((paper) => (
            <li key={paper.subject_id} className="grid gap-x-6 px-4 py-3 sm:grid-cols-[1.2fr_1.6fr_auto]">
              <span className="font-semibold break-words">{paperName(paper)}</span>
              <span>{paper.paper_date ? formatDate(paper.paper_date) : 'No date yet'}{paper.start_time && `, ${clock(paper.start_time)}`}{paper.end_time && ` to ${clock(paper.end_time)}`}</span>
              <span className="text-muted-foreground">{paper.max_marks} marks</span>
            </li>
          ))}
        </ul>
      ) : <p>This class does not take this exam.</p>}
    </main>
  )
}
