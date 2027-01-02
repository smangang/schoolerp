import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { gradeFor } from '@/lib/exams'
import { cn } from '@/lib/utils'
import { division, nextClass, passRule, subjectPercent, yearOutcome } from '@/lib/year-report'
import { getChild, getChildYear } from '../../../../data'

export const metadata: Metadata = { title: 'Year result' }

export default async function ChildYearPage({ params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params
  const child = await getChild(id)
  const result = await getChildYear(year, child.id)
  if (!result) notFound()
  const { student, exams, subjects, rules } = result
  const complete = !student.missing && student.full !== null
  const cell = 'px-3 py-2.5 text-right tabular-nums'
  const taken = subjects.filter(({ key }) => student.subjects[key] && (student.subjects[key].full !== null || student.subjects[key].missing))
  const graded = rules.activities.filter((area) => rules.scale.includes(student.activities[area]))
  const next = nextClass(student)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/family/${child.id}/results`} className="text-primary underline underline-offset-4">All results</Link>
      <h1 className="mt-3 text-3xl font-bold">Year {result.year}</h1>
      <p className="text-muted-foreground">{result.section}. Published on {formatDate(result.published_at)}</p>
      <p className="mt-4 text-xl font-bold">{[yearOutcome(student), complete && rules.show_total && `${student.total} of ${student.full} marks, ${student.score}%`, rules.show_division && division(student)?.toLowerCase()].filter(Boolean).join(', ')}</p>
      {next && <p className="font-semibold">{next}</p>}
      {student.rank !== null && <p>Rank {student.rank} of {student.class_size} in the class</p>}
      <table className="mt-4 w-full overflow-hidden rounded-lg border bg-card">
        <thead><tr className="border-b"><th scope="col" className="px-4 py-2.5 text-left">Subject</th><th scope="col" className={cell}>Year</th>{rules.show_grades && <th scope="col" className={cell}>Grade</th>}</tr></thead>
        <tbody>
          {taken.map(({ key, name, parts }) => {
            const line = student.subjects[key]
            const split = parts.length > 1
            return (
              <tr key={key} className="border-b align-top last:border-b-0">
                <th scope="row" className="px-4 py-2.5 text-left font-normal break-words">
                  <span className="font-semibold">{name}</span>{!line.counted && !line.missing && ', extra subject'}
                  {parts.filter(({ subject_id }) => line.parts[subject_id]).map(({ subject_id, type, full, pass }) => {
                    const part = line.parts[subject_id]
                    return (
                      <span key={subject_id} className="block text-muted-foreground">
                        {split && <>{type === 'Theory' ? 'Theory' : 'Practical or internal'}{part.marks !== null && !line.missing && <span className={cn(part.marks < pass && 'font-bold text-destructive')}> {part.marks}/{full}</span>}: </>}
                        {exams.filter(({ id }) => part.exams[id]).map(({ id, name }) => { const mark = part.exams[id]; return `${name} ${mark.status === 'Marked' ? `${mark.marks}/${mark.max}` : mark.status?.toLowerCase() ?? 'not entered'}` }).join(', ')}
                      </span>
                    )
                  })}
                </th>
                <td className={cn(cell, 'whitespace-nowrap', !line.missing && !line.passed && 'font-bold text-destructive')}>{line.missing ? 'Mark missing' : `${line.total}/${line.full}`}</td>
                {rules.show_grades && <td className={cell}>{!line.missing && gradeFor(subjectPercent(line), rules.grades)}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-muted-foreground">{exams.map(({ name, weight }) => `${name} counts ${weight}%`).join(', ')}. {passRule(rules, taken.flatMap(({ parts }) => parts))}</p>
      {graded.length > 0 && (
        <section aria-labelledby="activities" className="mt-5">
          <h2 id="activities" className="font-bold">Activities and conduct</h2>
          <dl className="mt-1 divide-y rounded-lg border bg-card">{graded.map((area) => <div key={area} className="flex justify-between gap-4 px-4 py-2"><dt className="min-w-0 break-words">{area}</dt><dd className="font-semibold">{student.activities[area]}</dd></div>)}</dl>
        </section>
      )}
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
