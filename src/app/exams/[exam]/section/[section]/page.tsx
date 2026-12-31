import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { describeMissing, gradeFor, outcome, paperName, passes, percent, showMark } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { canWriteRemarks, getExam, getPapers, getProgress, getResults } from '../../../data'

export const metadata: Metadata = { title: 'Results' }

export default async function SectionPage({ params }: { params: Promise<{ exam: string; section: string }> }) {
  const { exam: id, section: sectionId } = await params
  const exam = await getExam(id)
  if (!exam) notFound()
  const [session, progress] = await Promise.all([getSession(), getProgress(id)])
  // Only the sections this person may see are in the list.
  const section = progress.find(({ section_id }) => section_id === sectionId)
  if (!section) notFound()
  const published = exam.results_published
  const [results, papers, remarks] = await Promise.all([getResults(id, sectionId), getPapers(id, section.class_id), !published && canWriteRemarks(sectionId)])
  const office = session?.role !== 'teacher'
  const undated = papers.filter(({ paper_date }) => !paper_date).length
  const here = `/exams/${id}/section/${sectionId}`
  const written = results?.students.filter(({ remark }) => remark).length ?? 0
  const started = results?.students.some(({ marks }) => Object.keys(marks).length)
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/exams/${id}`} className="text-primary underline underline-offset-4">{exam.name}</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold break-words">{section.name}</h1>
          <p className="text-muted-foreground">{exam.term}, {exam.academic_years.name}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {office && !published && undated < papers.length && <a href={`${here}/admit-cards`} target="_blank" className={buttonVariants({ variant: 'outline' })}>Print admit cards</a>}
          {published && <a href={`${here}/report-cards`} target="_blank" className={buttonVariants()}>Print report cards</a>}
        </div>
      </div>
      {office && !published && undated > 0 && (
        <p className="mb-6 text-wait">{undated === papers.length ? 'Admit cards can be printed once the papers have dates.' : `${undated === 1 ? '1 paper has' : `${undated} papers have`} no date and will be missing on the admit cards.`}</p>
      )}
      {!published && (
        <section aria-labelledby="papers" className="mb-10 max-w-3xl">
          <h2 id="papers" className="mb-3 text-xl font-bold">Marks</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {section.papers.map((paper) => {
              const line = (
                <>
                  <span className="font-semibold break-words">{paperName(paper)}</span>
                  <span className={paper.missing ? 'text-wait' : 'text-open'}>{describeMissing(paper.missing, section.students)}</span>
                </>
              )
              const row = 'grid gap-x-6 px-4 py-3 sm:grid-cols-[1fr_auto]'
              return <li key={paper.subject_id}>{paper.can_enter ? <Link href={`${here}/marks/${paper.subject_id}`} className={cn(row, 'hover:bg-muted')}>{line}</Link> : <div className={row}>{line}</div>}</li>
            })}
          </ul>
          {remarks && results && results.students.length > 0 && (
            <p className="mt-4"><Link href={`${here}/remarks`} className="text-primary underline underline-offset-4">Write remarks for the report cards</Link>, {written} of {results.students.length} written</p>
          )}
        </section>
      )}
      {!results ? <p className="text-muted-foreground">Results appear here once they are published.</p> : started && (
        <section aria-labelledby="results">
          <h2 id="results" className="mb-1 text-xl font-bold">{published ? 'Results' : 'Results so far'}</h2>
          <p className="mb-3 text-muted-foreground">Marks in red are below the pass mark of {exam.pass_percent}%. Ranks are among the whole class, for students who passed every paper.</p>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-left">
              <thead className="border-b align-bottom">
                <tr>
                  <th scope="col" className="sticky left-0 bg-card px-4 py-3">Student</th>
                  {results.papers.map((paper) => <th key={paper.subject_id} scope="col" className="px-3 py-3 text-right">{paperName(paper)}<span className="block font-normal text-muted-foreground">of {paper.max_marks}</span></th>)}
                  <th scope="col" className="px-3 py-3 text-right">Total</th>
                  <th scope="col" className="px-3 py-3 text-right">%</th>
                  <th scope="col" className="px-3 py-3">Grade</th>
                  <th scope="col" className="px-3 py-3">Result</th>
                  <th scope="col" className="px-3 py-3 text-right">Rank</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {results.students.map((row) => {
                  const score = row.missing ? null : percent(row.total, row.maximum)
                  return (
                    <tr key={row.id}>
                      <th scope="row" className="sticky left-0 max-w-52 bg-card px-4 py-2.5 font-semibold break-words">
                        {published ? <a href={`${here}/report-cards?student=${row.id}`} target="_blank" className="text-primary underline underline-offset-4">{row.full_name}</a> : row.full_name}
                      </th>
                      {results.papers.map((paper) => {
                        const mark = row.marks[paper.subject_id]
                        return <td key={paper.subject_id} className={cn('px-3 py-2.5 text-right tabular-nums', mark && !passes(mark, paper.max_marks, exam.pass_percent) && 'font-semibold text-closed', mark?.status === 'Exempt' && 'text-muted-foreground')}>{showMark(mark)}</td>
                      })}
                      <td className="px-3 py-2.5 text-right tabular-nums">{row.maximum > 0 && `${row.total}/${row.maximum}`}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{score}</td>
                      <td className="px-3 py-2.5">{gradeFor(score, exam.grades)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{outcome(row)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{row.rank}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {published && <p className="mt-3 text-muted-foreground">Choose a name to print one report card.</p>}
        </section>
      )}
    </main>
  )
}
