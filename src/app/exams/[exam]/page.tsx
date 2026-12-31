import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { describePapers } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getExam, getProgress } from '../data'
import { Publish } from './publish'

export const metadata: Metadata = { title: 'Exam' }

interface ClassRow { id: string; name: string; subjects: { exam_papers: { paper_date: string | null }[] }[] }

/** "2 March 2027 to 10 March 2027", or what is still missing. */
function dates(papers: { paper_date: string | null }[]) {
  const days = papers.flatMap(({ paper_date }) => paper_date ?? []).sort()
  if (!days.length) return 'No dates yet'
  const span = days[0] === days.at(-1) ? formatDate(days[0]) : `${formatDate(days[0])} to ${formatDate(days.at(-1)!)}`
  return days.length < papers.length ? `${span}, ${papers.length - days.length} without a date` : span
}

export default async function ExamPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: id } = await params
  const exam = await getExam(id)
  if (!exam) notFound()
  const [session, progress, { data, error }] = await Promise.all([
    getSession(), getProgress(id),
    (await createClient()).from('classes').select('id, name, subjects(exam_papers(paper_date))').eq('subjects.exam_papers.exam_id', id).order('sort_order').order('name').returns<ClassRow[]>(),
  ])
  if (error) throw new Error(`Reading classes failed: ${error.message}`)
  const admin = session?.role === 'super_admin'
  const teacher = session?.role === 'teacher'
  const classes = data.map(({ subjects, ...row }) => ({ ...row, subjects: subjects.length, papers: subjects.flatMap(({ exam_papers }) => exam_papers) }))
  const taking = classes.filter(({ id: classId, papers }) => papers.length && (!teacher || progress.some(({ class_id }) => class_id === classId)))
  const others = classes.filter(({ papers, subjects }) => !papers.length && subjects)
  const open = progress.filter(({ papers }) => papers.some(({ missing }) => missing)).length
  return (
    <main className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/exams" className="text-primary underline underline-offset-4">All exams</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold break-words">{exam.name}</h1>
          <p className="text-muted-foreground">{exam.term}, {exam.academic_years.name}</p>
        </div>
        {admin && <Link href={`/exams/${id}/settings`} className={buttonVariants({ variant: 'outline' })}>Pass mark and grades</Link>}
      </div>
      <div className="mb-8 border-l-4 border-primary bg-card px-5 py-4">
        <p className="font-semibold">
          {exam.results_published ? `Results published on ${formatDate(exam.published_at!)}`
            : !progress.length ? 'No students to enter marks for yet'
              : open ? `${open === 1 ? '1 section still needs' : `${open} sections still need`} marks` : 'All marks are in'}
        </p>
        <p className="text-muted-foreground">{exam.results_published ? 'Marks are locked and report cards can be printed.' : 'Report cards can be printed once the results are published.'}</p>
        {admin && progress.length > 0 && <Publish exam={id} name={exam.name} published={exam.results_published} open={open} />}
      </div>
      {taking.map((row) => (
        <section key={row.id} aria-labelledby={row.id} className="mb-8">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 id={row.id} className="text-xl font-bold">{row.name}</h2>
            <p><span className="text-muted-foreground">{dates(row.papers)}.</span> <Link href={`/exams/${id}/papers/${row.id}`} className="text-primary underline underline-offset-4">{admin && !exam.results_published ? 'Set papers and dates' : 'Papers and dates'}</Link></p>
          </div>
          {progress.some(({ class_id }) => class_id === row.id) ? (
            <ul className="divide-y rounded-lg border bg-card">
              {progress.filter(({ class_id }) => class_id === row.id).map((section) => (
                <li key={section.section_id}>
                  <Link href={`/exams/${id}/section/${section.section_id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[1fr_auto]">
                    <span className="font-semibold break-words">{section.name}</span>
                    <span className={exam.results_published ? 'text-muted-foreground' : section.papers.some(({ missing }) => missing) ? 'text-wait' : 'text-open'}>{exam.results_published ? 'Results and report cards' : describePapers(section.papers)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-lg border border-dashed border-input px-4 py-3 text-muted-foreground">{exam.results_published ? 'No marks were entered.' : 'No students in sections yet.'}</p>}
        </section>
      ))}
      {!taking.length && <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">{teacher ? 'You teach no class that takes this exam.' : 'No class takes this exam yet.'}</p>}
      {admin && !exam.results_published && others.length > 0 && (
        <p className="text-muted-foreground">Not taking it: {others.map(({ id: classId, name }, i) => <span key={classId}>{i > 0 && ', '}<Link href={`/exams/${id}/papers/${classId}`} className="text-primary underline underline-offset-4">{name}</Link></span>)}. Choose a class to add its papers.</p>
      )}
    </main>
  )
}
