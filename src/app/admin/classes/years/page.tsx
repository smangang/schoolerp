import type { Metadata } from 'next'
import Link from 'next/link'
import { suggestYear } from '@/lib/classes'
import { today } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { Years, type Year } from './years'

export const metadata: Metadata = { title: 'School years' }

export default async function YearsPage() {
  const { data, error } = await (await createClient())
    .from('academic_years').select('id, name, start_date, end_date, is_current').order('start_date', { ascending: false }).returns<Year[]>()
  if (error) throw new Error(`Reading school years failed: ${error.message}`)
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/classes" className="text-primary underline underline-offset-4">All classes</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">School years</h1>
      <Years years={data} suggested={suggestYear(today(), data[0]?.end_date)} />
    </main>
  )
}
