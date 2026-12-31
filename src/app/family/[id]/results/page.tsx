import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { gradeFor, outcome, paperName, passes, percent, showMark } from '@/lib/exams'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { getChild, getChildExams, getChildResult, getChildYears } from '../../data'

export const metadata: Metadata = { title: 'Results' }

export default async function ChildResults({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [child, query] = [await getChild((await params).id), await searchParams]
  const [exams, years] = await Promise.all([getChildExams(child.id), getChildYears(child.id)])
  const exam = exams.find(({ id }) => id === query.exam) ?? exams[0]
  const result = exam && (await getChildResult(exam.id, child.id))
  if (!exam || !result) {
    return (
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
        <h1 className="mb-6 text-3xl font-bold">Results</h1>
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">No results yet. They appear here when the school publishes them.</p>
      </main>
    )
  }
  const { papers, student, section } = result
  const score = student.missing ? null : percent(student.total, student.maximum)
  const cell = 'px-3 py-2.5 text-right tabular-nums'
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold break-words">{exam.name}</h1>
      <p className="text-muted-foreground">{exam.term}, {exam.academic_years.name}, {section}. Published on {formatDate(exam.published_at!)}</p>
      <p className="mt-4 text-xl font-bold">
        {outcome(student)}{score !== null && `, ${score}%`}{score !== null && gradeFor(score, exam.grades) && `, grade ${gradeFor(score, exam.grades)}`}
      </p>
      {student.rank !== null && <p>Rank {student.rank} of {student.class_size} in the class</p>}
      <table className="mt-4 w-full overflow-hidden rounded-lg border bg-card">
        <thead><tr className="border-b"><th scope="col" className="px-4 py-2.5 text-left">Subject</th><th scope="col" className={cell}>Marks</th><th scope="col" className={cell}>Grade</th></tr></thead>
        <tbody>
          {papers.map((paper) => {
            const mark = student.marks[paper.subject_id]
            const failed = mark && !passes(mark, paper.max_marks, exam.pass_percent)
            return (
              <tr key={paper.subject_id} className="border-b">
                <th scope="row" className="px-4 py-2.5 text-left font-normal break-words">{paperName(paper)}</th>
                <td className={cn(cell, failed && 'font-bold text-destructive')}>{showMark(mark) || 'Not entered'}{mark?.status === 'Marked' && ` of ${paper.max_marks}`}</td>
                <td className={cell}>{mark?.status === 'Marked' ? gradeFor(percent(mark.marks!, paper.max_marks), exam.grades) : ''}</td>
              </tr>
            )
          })}
          <tr className="font-bold"><th scope="row" className="px-4 py-2.5 text-left">Total</th><td className={cell}>{student.total} of {student.maximum}</td><td className={cell}>{gradeFor(score, exam.grades)}</td></tr>
        </tbody>
      </table>
      <p className="mt-2 text-muted-foreground">Pass mark: {exam.pass_percent}% in each subject</p>
      {student.remark && (
        <section aria-labelledby="remark" className="mt-5 border-l-4 border-primary bg-card px-5 py-4">
          <h2 id="remark" className="font-bold">Class teacher’s remarks</h2>
          <p className="break-words">{student.remark}</p>
        </section>
      )}
      <p className="mt-5"><a href={`/family/${child.id}/results/${exam.id}/report-card`} target="_blank" className={buttonVariants()}>Open the report card</a></p>
      {years.length > 0 && (
        <section aria-labelledby="years" className="mt-10">
          <h2 id="years" className="mb-2 text-xl font-bold">Whole year</h2>
          <ul>{years.map(({ id, name }) => <li key={id} className="border-t py-2"><Link href={`/family/${child.id}/results/year/${id}`} className="text-primary underline underline-offset-4">Year result {name}</Link></li>)}</ul>
        </section>
      )}
      {exams.length > 1 && (
        <section aria-labelledby="others" className="mt-10">
          <h2 id="others" className="mb-2 text-xl font-bold">Other exams</h2>
          <ul>{exams.filter(({ id }) => id !== exam.id).map(({ id, name, academic_years }) => <li key={id} className="border-t py-2"><Link href={`?exam=${id}`} className="text-primary underline underline-offset-4">{name}</Link>, {academic_years.name}</li>)}</ul>
        </section>
      )}
    </main>
  )
}
