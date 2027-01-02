import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { canWriteRemarks } from '@/app/exams/data'
import { buttonVariants } from '@/components/ui/button'
import { gradeFor } from '@/lib/exams'
import { cn } from '@/lib/utils'
import { division, passRule, subjectPercent, yearOutcome } from '@/lib/year-report'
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
  const { rules } = results
  const here = `/exams/year/${id}/section/${sectionId}`
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/year/${id}`} className="text-primary underline underline-offset-4">Year report cards</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold break-words">{section.name}</h1>
          <p className="text-muted-foreground">{year.name}: {results.exams.map(({ name, weight }) => `${name} ${weight}%`).join(', ')}</p>
        </div>
        <a href={`${here}/report-cards`} target="_blank" className={buttonVariants({ variant: published ? 'default' : 'outline' })}>{published ? 'Print report cards' : 'See drafts of the cards'}</a>
      </div>
      {remarks && <p className="mb-6"><Link href={`${here}/remarks`} className="text-primary underline underline-offset-4">Write remarks and grade activities</Link>, {results.students.filter(({ remark }) => remark).length} of {results.students.length} written</p>}
      <h2 className="mb-1 text-xl font-bold">{published ? 'Results' : 'Results so far'}</h2>
      <p className="mb-3 text-muted-foreground">Each subject shows its marks for the year. Red is not passed. {passRule(rules, results.subjects.flatMap(({ parts }) => parts))} Ranks are among those of the whole class who passed{!rules.show_rank && ', and are not printed on these cards'}.</p>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-left">
          <thead className="border-b align-bottom">
            <tr>
              <th scope="col" className="sticky left-0 bg-card px-4 py-3">Student</th>
              {results.subjects.map(({ key, name }) => <th key={key} scope="col" className="px-3 py-3 text-right">{name}</th>)}
              {rules.show_total && <><th scope="col" className="px-3 py-3 text-right">Total</th><th scope="col" className="px-3 py-3 text-right">%</th></>}
              <th scope="col" className="px-3 py-3">Result</th>
              {rules.show_division && <th scope="col" className="px-3 py-3">Division</th>}
              <th scope="col" className="px-3 py-3 text-right">Rank</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {results.students.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="sticky left-0 max-w-52 bg-card px-4 py-2.5 font-semibold break-words">
                  <a href={`${here}/report-cards?student=${row.id}`} target="_blank" className="text-primary underline underline-offset-4">{row.full_name}</a>
                </th>
                {results.subjects.map(({ key, parts }) => {
                  const line = row.subjects[key]
                  if (!line || line.missing || line.full === null) return <td key={key} className={cn('px-3 py-2.5 text-right', line?.missing && 'text-wait')}>{line && (line.missing ? 'Mark missing' : 'Exempt')}</td>
                  const split = parts.length > 1 && parts.map(({ subject_id }) => line.parts[subject_id]?.marks ?? '–').join(' + ')
                  return (
                    <td key={key} className={cn('px-3 py-2.5 text-right tabular-nums', !line.passed && 'font-semibold text-closed')}>
                      <span className="whitespace-nowrap">{line.total}/{line.full}{rules.show_grades && ` ${gradeFor(subjectPercent(line), rules.grades)}`}</span>
                      {split && <span className="block text-sm font-normal whitespace-nowrap text-muted-foreground">{split}</span>}
                      {!line.counted && <span className="block text-sm font-normal text-muted-foreground">extra</span>}
                    </td>
                  )
                })}
                {rules.show_total && <><td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{!row.missing && row.full !== null && `${row.total}/${row.full}`}</td><td className="px-3 py-2.5 text-right tabular-nums">{!row.missing && row.score}</td></>}
                <td className="px-3 py-2.5 whitespace-nowrap">{yearOutcome(row)}</td>
                {rules.show_division && <td className="px-3 py-2.5 whitespace-nowrap">{division(row)}</td>}
                <td className="px-3 py-2.5 text-right tabular-nums">{row.rank}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-muted-foreground">{published ? 'Choose a name to print one report card.' : 'Choose a name to see a draft of one report card.'}</p>
    </main>
  )
}
