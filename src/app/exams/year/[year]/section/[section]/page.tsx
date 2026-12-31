import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { canWriteRemarks } from '@/app/exams/data'
import { buttonVariants } from '@/components/ui/button'
import { gradeFor, paperName } from '@/lib/exams'
import { cn } from '@/lib/utils'
import { yearOutcome } from '@/lib/year-report'
import { getYearReport, getYearResults, getYearSections } from '../../../data'

export const metadata: Metadata = { title: 'Year results' }

export default async function YearSectionPage({ params }: { params: Promise<{ year: string; section: string }> }) {
  const { year: id, section: sectionId } = await params
  const year = await getYearReport(id)
  const section = year?.report && (await getYearSections(id)).find(({ section_id }) => section_id === sectionId)
  if (!year?.report || !section) notFound()
  const { report } = year
  const published = Boolean(report.published_at)
  const [results, remarks] = await Promise.all([getYearResults(id, sectionId), !published && canWriteRemarks(sectionId)])
  if (!results) notFound()
  const here = `/exams/year/${id}/section/${sectionId}`
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/year/${id}`} className="text-primary underline underline-offset-4">Year report cards</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold break-words">{section.name}</h1>
          <p className="text-muted-foreground">{year.name}: {results.exams.map(({ name, weight }) => `${name} ${weight}%`).join(', ')}</p>
        </div>
        {published && <a href={`${here}/report-cards`} target="_blank" className={buttonVariants()}>Print report cards</a>}
      </div>
      {remarks && <p className="mb-6"><Link href={`${here}/remarks`} className="text-primary underline underline-offset-4">Write remarks for the report cards</Link>, {results.students.filter(({ remark }) => remark).length} of {results.students.length} written</p>}
      <h2 className="mb-1 text-xl font-bold">{published ? 'Results' : 'Results so far'}</h2>
      <p className="mb-3 text-muted-foreground">Each subject shows its result for the year in %. Red is below the pass mark of {report.pass_percent}%. Ranks are among the whole class, for students who passed every subject.</p>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-left">
          <thead className="border-b align-bottom">
            <tr>
              <th scope="col" className="sticky left-0 bg-card px-4 py-3">Student</th>
              {results.subjects.map((subject) => <th key={subject.subject_id} scope="col" className="px-3 py-3 text-right">{paperName(subject)}</th>)}
              <th scope="col" className="px-3 py-3 text-right">Year %</th>
              <th scope="col" className="px-3 py-3">Grade</th>
              <th scope="col" className="px-3 py-3">Result</th>
              <th scope="col" className="px-3 py-3 text-right">Rank</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {results.students.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="sticky left-0 max-w-52 bg-card px-4 py-2.5 font-semibold break-words">
                  {published ? <a href={`${here}/report-cards?student=${row.id}`} target="_blank" className="text-primary underline underline-offset-4">{row.full_name}</a> : row.full_name}
                </th>
                {results.subjects.map(({ subject_id }) => {
                  const line = row.subjects[subject_id]
                  const lacking = line && Object.values(line.exams).some(({ status }) => status === null)
                  return <td key={subject_id} className={cn('px-3 py-2.5 text-right tabular-nums', lacking ? 'text-wait' : line?.result != null && line.result < report.pass_percent && 'font-semibold text-closed')}>{lacking ? 'Mark missing' : line ? line.result ?? 'Exempt' : ''}</td>
                })}
                <td className="px-3 py-2.5 text-right tabular-nums">{!row.missing && row.score}</td>
                <td className="px-3 py-2.5">{!row.missing && gradeFor(row.score, report.grades)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">{yearOutcome(row)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{row.rank}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {published && <p className="mt-3 text-muted-foreground">Choose a name to print one report card.</p>}
    </main>
  )
}
