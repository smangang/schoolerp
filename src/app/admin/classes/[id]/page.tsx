import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'
import { ClassEditor, type Section, type Subject, type Teacher } from './class-editor'

export const metadata: Metadata = { title: 'Class' }

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const supabase = await createClient()
  const [classes, sections, subjects, teachers] = await Promise.all([
    supabase.from('classes').select('id, name').order('sort_order').order('name'),
    supabase.from('sections').select('id, section_name, class_teacher_id, capacity').eq('class_id', id).order('section_name').returns<Section[]>(),
    supabase.from('subjects').select('id, name, code, type, teacher_id').eq('class_id', id).order('name').order('type').returns<Subject[]>(),
    // Everyone, so that a teacher who has left still shows by name where they were assigned.
    supabase.from('profiles').select('id, full_name, role, is_active').in('role', ['teacher', 'accountant', 'super_admin']).order('full_name'),
  ])
  const failed = [classes, sections, subjects, teachers].find(({ error }) => error)
  if (failed) throw new Error(`Reading a class failed: ${failed.error?.message}`)
  const place = classes.data!.findIndex((row) => row.id === id)
  if (place < 0) notFound()

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/classes" className="text-primary underline underline-offset-4">All classes</Link>
      <h1 className="mt-3 mb-8 text-3xl font-bold break-words">{classes.data![place].name}</h1>
      <ClassEditor
        id={id}
        name={classes.data![place].name}
        after={classes.data![place - 1]?.id ?? ''}
        others={classes.data!.filter((row) => row.id !== id)}
        sections={sections.data!}
        subjects={subjects.data!}
        teachers={teachers.data!.map((person): Teacher => ({ id: person.id, name: person.full_name, available: person.role === 'teacher' && person.is_active }))}
      />
    </main>
  )
}
