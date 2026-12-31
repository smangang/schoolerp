import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { describeMissing, paperName } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { getExams, getProgress } from './data'

export const metadata: Metadata = { title: 'Exams' }

export default async function ExamsPage() {
  const [session, exams] = await Promise.all([getSession(), getExams()])
  const admin = session?.role === 'super_admin'
  const teacher = session?.role === 'teacher'
  // What this teacher still has to enter, straight from the first screen.
  const work = teacher ? (await Promise.all(exams.filter((exam) => !exam.results_published).map(async (exam) => ({
    exam,
    sheets: (await getProgress(exam.id)).flatMap(({ section_id, name, students, papers }) => papers.filter(({ can_enter }) => can_enter).map((paper) => ({ ...paper, section_id, section: name, students }))),
  })))).filter(({ sheets }) => sheets.length) : []
  const years = [...new Set(exams.map(({ academic_years }) => academic_years.name))]
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-6">
        <h1 className="text-3xl font-bold">Exams</h1>
        {(admin || teacher) && (
          <div className="flex flex-wrap gap-3">
            <Link href="/meetings" className={buttonVariants({ variant: 'outline' })}>Parent-teacher meetings</Link>
            {admin && <Link href="/exams/new" className={buttonVariants()}>Add an exam</Link>}
          </div>
        )}
      </div>
      {work.map(({ exam, sheets }) => (
        <section key={exam.id} aria-label={`Marks for ${exam.name}`} className="mb-10 max-w-3xl">
          <h2 className="mb-3 text-xl font-bold">Your marks for {exam.name}, {exam.term}</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {sheets.map((sheet) => (
              <li key={`${sheet.section_id} ${sheet.subject_id}`}>
                <Link href={`/exams/${exam.id}/section/${sheet.section_id}/marks/${sheet.subject_id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_auto]">
                  <span className="font-semibold break-words">{sheet.section}, {paperName(sheet)}</span>
                  <span className={sheet.missing ? 'text-wait' : 'text-open'}>{describeMissing(sheet.missing, sheet.students)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {years.map((year) => (
        <section key={year} aria-label={year} className="mb-8 max-w-3xl">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 className="text-xl font-bold">{teacher ? `All exams of ${year}` : year}</h2>
            <Link href={`/exams/year/${exams.find(({ academic_years }) => academic_years.name === year)!.academic_year_id}`} className="text-primary underline underline-offset-4">Year report cards</Link>
          </div>
          <ul className="divide-y rounded-lg border bg-card">
            {exams.filter(({ academic_years }) => academic_years.name === year).map((exam) => (
              <li key={exam.id}>
                <Link href={`/exams/${exam.id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_auto]">
                  <span className="min-w-0 break-words"><span className="font-semibold">{exam.name}</span>, {exam.term}</span>
                  <span className={exam.results_published ? 'text-open' : 'text-muted-foreground'}>{exam.results_published ? 'Results published' : 'Not published yet'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!exams.length && (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">
          {admin ? 'No exams yet. Add one, set the dates of its papers, and teachers can enter marks for their subjects.' : 'No exams yet. The super admin adds them.'}
        </p>
      )}
    </main>
  )
}
