import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { paperName } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { getHomework, whoFor } from '../data'
import { HomeworkForm } from '../homework-form'
import { DeleteHomework } from './delete-homework'

export const metadata: Metadata = { title: 'Homework' }

/** Its teacher changes or deletes it here. The super admin can only delete. */
export default async function ChangeHomeworkPage({ params }: { params: Promise<{ id: string }> }) {
  const [session, homework] = await Promise.all([getSession(), params.then(({ id }) => getHomework(id))])
  const own = homework?.teacher_id === session?.id && session?.role === 'teacher'
  if (!homework || !(own || session?.role === 'super_admin')) notFound()
  const { id, title, description, due_date, attachment_paths } = homework
  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/homework" className="text-primary underline underline-offset-4">All homework</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{own ? 'Change homework' : title}</h1>
      <p className="mb-6 text-muted-foreground">{whoFor(homework)}, {paperName(homework.subjects)}{!own && homework.profiles && `, set by ${homework.profiles.full_name}`}</p>
      {own && <HomeworkForm saved={{ id, title, description, due_date, attachment_paths }} />}
      <DeleteHomework id={id} title={title} />
    </main>
  )
}
