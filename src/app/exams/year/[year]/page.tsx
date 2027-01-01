import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { getYearReport, getYearSections } from '../data'
import { PublishYear } from './publish-year'

export const metadata: Metadata = { title: 'Year report cards' }

export default async function YearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year: id } = await params
  const [session, year] = await Promise.all([getSession(), getYearReport(id)])
  if (!year) notFound()
  const admin = session?.role === 'super_admin'
  const { report } = year
  const sections = report ? await getYearSections(id) : []
  const counted = year.exams.filter(({ weight }) => weight)
  const waiting = counted.filter(({ results_published }) => !results_published)
  const total = counted.reduce((sum, { weight }) => sum + weight!, 0)
  const incomplete = sections.reduce((sum, section) => sum + section.incomplete, 0)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/exams" className="text-primary underline underline-offset-4">All exams</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">Year report cards</h1>
          <p className="text-muted-foreground">{year.name}</p>
        </div>
        {admin && report && !report.published_at && <Link href={`/exams/year/${id}/settings`} className={buttonVariants({ variant: 'outline' })}>Exams, pass mark and grades</Link>}
      </div>
      {!report ? (
        <div className="space-y-4 rounded-lg border border-dashed border-input p-6">
          <p>{admin ? 'Several exams can make one result for the year. Choose which ones count and how much.' : 'The super admin has not chosen the exams that count for the year yet.'}</p>
          {admin && (year.exams.length ? <Link href={`/exams/year/${id}/settings`} className={buttonVariants()}>Choose the exams</Link> : <p>This school year has no exams yet.</p>)}
        </div>
      ) : (
        <>
          <div className="mb-8 border-l-4 border-primary bg-card px-5 py-4">
            <p className="font-semibold">{report.published_at ? `Published on ${formatDate(report.published_at)}` : waiting.length ? 'Waiting for exam results' : total !== 100 ? 'An exam that counted was deleted' : 'Ready to publish'}</p>
            <p className="text-muted-foreground">
              {report.published_at ? 'Report cards can be printed, and families see theirs under Results.'
                : waiting.length ? `Publish the results of ${waiting.map(({ name }) => name).join(', ')} first.`
                  : total !== 100 ? 'Set again how much each exam counts.'
                    : 'Report cards can be printed, and families see them, once they are published.'}
            </p>
            {admin && (report.published_at || (!waiting.length && total === 100 && sections.length > 0)) && <PublishYear year={id} name={year.name} published={Boolean(report.published_at)} incomplete={incomplete} />}
          </div>
          {report.published_at && session?.role !== 'teacher' && <p className="mb-8"><Link href={`/admin/students/merit?year=${id}`} className="text-primary underline underline-offset-4">Merit students and their certificates</Link></p>}
          <h2 className="mb-3 text-xl font-bold">Exams that count</h2>
          <ul className="mb-8 divide-y rounded-lg border bg-card">
            {counted.map((exam) => (
              <li key={exam.id} className="flex flex-wrap justify-between gap-x-6 px-4 py-3">
                <span className="min-w-0 break-words"><Link href={`/exams/${exam.id}`} className="font-semibold text-primary underline underline-offset-4">{exam.name}</Link>, {exam.term}</span>
                <span>{!exam.results_published && <span className="text-wait">Not published yet, </span>}{exam.weight}%</span>
              </li>
            ))}
          </ul>
          <h2 className="mb-3 text-xl font-bold">Sections</h2>
          {sections.length ? (
            <ul className="divide-y rounded-lg border bg-card">
              {sections.map((section) => (
                <li key={section.section_id}>
                  <Link href={`/exams/year/${id}/section/${section.section_id}`} className="flex flex-wrap justify-between gap-x-6 px-4 py-3 hover:bg-muted">
                    <span className="font-semibold break-words">{section.name}</span>
                    <span className={section.incomplete ? 'text-wait' : 'text-muted-foreground'}>{section.incomplete ? `${section.incomplete} of ${section.students} lack marks` : section.students === 1 ? '1 student' : `${section.students} students`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{session?.role === 'accountant' && !report.published_at ? 'The sections appear here once the year is published.' : 'No marks in these exams yet.'}</p>}
        </>
      )}
    </main>
  )
}
