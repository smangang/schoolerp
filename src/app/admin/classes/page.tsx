import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { NewClassForm } from './new-class-form'

export const metadata: Metadata = { title: 'Classes' }

interface Row {
  id: string
  name: string
  sections: { id: string; section_name: string; class_teacher_id: string | null }[]
  subjects: { id: string; teacher_id: string | null }[]
}

export default async function ClassesPage() {
  const supabase = await createClient()
  const [classes, year] = await Promise.all([
    supabase.from('classes').select('id, name, sections(id, section_name, class_teacher_id), subjects(id, teacher_id)')
      .order('sort_order').order('name').order('section_name', { referencedTable: 'sections' }).returns<Row[]>(),
    supabase.from('academic_years').select('name, start_date, end_date').eq('is_current', true).maybeSingle(),
  ])
  if (classes.error || year.error) throw new Error(`Reading classes failed: ${(classes.error ?? year.error)?.message}`)

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-5 text-3xl font-bold">Classes</h1>
      <section aria-label="School year" className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card px-5 py-4">
        {year.data ? (
          <p><span className="text-xl font-bold">School year {year.data.name}</span><span className="block text-muted-foreground">{formatDate(year.data.start_date)} to {formatDate(year.data.end_date)}</span></p>
        ) : (
          <p><span className="text-xl font-bold">No school year yet</span><span className="block text-muted-foreground">Exams and fees need one.</span></p>
        )}
        <div className="flex flex-wrap gap-3">
          {year.data && <Link href="/admin/classes/next" className={buttonVariants({ variant: 'outline' })}>Next school year</Link>}
          <Link href="/holidays" className={buttonVariants({ variant: 'outline' })}>Holidays</Link>
          <Link href="/admin/classes/years" className={buttonVariants({ variant: year.data ? 'outline' : 'default' })}>{year.data ? 'School years' : 'Set the school year'}</Link>
        </div>
      </section>

      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_18rem]">
        {classes.data.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {classes.data.map(({ id, name, sections, subjects }) => (
              <li key={id}>
                <Link href={`/admin/classes/${id}`} className="grid gap-x-6 px-4 py-3 hover:bg-muted sm:grid-cols-[9rem_1fr] sm:items-baseline">
                  <span className="text-lg font-semibold break-words">{name}</span>
                  <span>
                    {sections.length ? `Sections ${sections.map(({ section_name }) => section_name).join(', ')}` : <span className="text-wait">No sections yet</span>}
                    <span className="block text-muted-foreground">{describe(sections, subjects)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Add the first class to begin.</p>}
        <NewClassForm classes={classes.data.map(({ id, name }) => ({ id, name }))} />
      </div>
    </main>
  )
}

/** Subject count, then whatever is still missing. */
function describe(sections: Row['sections'], subjects: Row['subjects']): string {
  if (!subjects.length) return 'No subjects yet'
  const parts = [subjects.length === 1 ? '1 subject' : `${subjects.length} subjects`]
  const noTeacher = subjects.filter((subject) => !subject.teacher_id).length
  const noClassTeacher = sections.filter((section) => !section.class_teacher_id).length
  if (noTeacher) parts.push(`${noTeacher} without a teacher`)
  if (noClassTeacher) parts.push(noClassTeacher === 1 ? '1 section without a class teacher' : `${noClassTeacher} sections without a class teacher`)
  return parts.join(', ')
}
