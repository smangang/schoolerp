import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import type { NextYear, PlanStudent } from '@/lib/next-year'
import { createClient } from '@/lib/supabase/server'
import { StudentPlan } from '../plan-forms'

export const metadata: Metadata = { title: 'Next school year' }

export default async function PlacePage({ params }: { params: Promise<{ place: string }> }) {
  const { place } = await params
  const recent = place === 'new'
  if (!recent && !isUuid(place)) notFound()
  const supabase = await createClient()
  const { data: overview, error } = await supabase.rpc('next_year_plan')
  if (error) throw new Error(`Reading the plan for the next school year failed: ${error.message}`)
  const { next } = overview as NextYear
  if (!next) notFound()
  const [list, classes] = await Promise.all([supabase.rpc('next_year_students', { target: next.id, place }), getClassOptions()])
  if (list.error) throw new Error(`Reading the students for the next school year failed: ${list.error.message}`)
  const students = list.data as PlanStudent[]
  return (
    <main className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/classes/next" className="text-primary underline underline-offset-4">Next school year</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">{recent ? 'Added in the last 60 days' : `${students[0]?.from ?? 'No students'} in ${next.name}`}</h1>
      <p className="mb-4 text-muted-foreground">{recent ? `Tick those who were admitted for ${next.name} and let them stay in their class. They would go up otherwise.` : 'Tick the students who do something other than the rest of the section.'}</p>
      {students.length ? <StudentPlan year={next.id} students={students} classes={classes} recent={recent} />
        : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody is on this list any more.</p>}
    </main>
  )
}
