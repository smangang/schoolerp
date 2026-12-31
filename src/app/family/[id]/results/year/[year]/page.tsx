import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { gradeFor, paperName } from '@/lib/exams'
import { cn } from '@/lib/utils'
import { showYearMark, yearOutcome } from '@/lib/year-report'
import { getChild, getChildYear } from '../../../../data'

export const metadata: Metadata = { title: 'Year result' }

export default async function ChildYearPage({ params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params
  const child = await getChild(id)
  const result = await getChildYear(year, child.id)
  if (!result) notFound()
  const { student, exams, subjects, grades } = result
  const complete = !student.missing
  const cell = 'px-3 py-2.5 text-right tabular-nums'
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/family/${child.id}/results`} className="text-primary underline underline-offset-4">All results</Link>
      <h1 className="mt-3 text-3xl font-bold">Year {result.year}</h1>
      <p className="text-muted-foreground">{result.section}. Published on {formatDate(result.published_at)}</p>
      <p className="mt-4 text-xl font-bold">{yearOutcome(student)}{complete && student.score !== null && `, ${student.score}%, grade ${gradeFor(student.score, grades)}`}</p>
      {student.rank !== null && <p>Rank {student.rank} of {student.class_size} in the class</p>}
      <table className="mt-4 w-full overflow-hidden rounded-lg border bg-card">
        <thead><tr className="border-b"><th scope="col" className="px-4 py-2.5 text-left">Subject</th><th scope="col" className={cell}>Year</th><th scope="col" className={cell}>Grade</th></tr></thead>
        <tbody>
          {subjects.filter(({ subject_id }) => student.subjects[subject_id]).map((subject) => {
            const line = student.subjects[subject.subject_id]
            const lacking = Object.values(line.exams).some(({ status }) => status === null)
            return (
              <tr key={subject.subject_id} className="border-b align-top last:border-b-0">
                <th scope="row" className="px-4 py-2.5 text-left font-normal break-words">
                  <span className="font-semibold">{paperName(subject)}</span>
                  <span className="block text-muted-foreground">{exams.filter(({ id }) => line.exams[id]).map(({ id, name }) => `${name} ${showYearMark(line.exams[id])}`).join(', ')}</span>
                </th>
                <td className={cn(cell, !lacking && line.result !== null && line.result < result.pass_percent && 'font-bold text-destructive')}>{lacking ? 'Mark missing' : line.result === null ? 'Exempt' : `${line.result}%`}</td>
                <td className={cell}>{!lacking && gradeFor(line.result, grades)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-muted-foreground">{exams.map(({ name, weight }) => `${name} counts ${weight}%`).join(', ')}. Pass mark: {result.pass_percent}% in the year result of each subject.</p>
      {student.remark && (
        <section aria-labelledby="remark" className="mt-5 border-l-4 border-primary bg-card px-5 py-4">
          <h2 id="remark" className="font-bold">Class teacher’s remarks</h2>
          <p className="break-words">{student.remark}</p>
        </section>
      )}
      <p className="mt-5"><a href={`/family/${child.id}/results/year/${year}/report-card`} target="_blank" className={buttonVariants()}>Open the report card</a></p>
    </main>
  )
}
