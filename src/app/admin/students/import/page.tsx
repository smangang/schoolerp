import type { Metadata } from 'next'
import Link from 'next/link'
import { COLUMNS } from '@/lib/student-import'
import { ImportForm } from './import-form'

export const metadata: Metadata = { title: 'Import students' }

export default function ImportPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/students" className="text-primary underline underline-offset-4">All students</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Import students from Excel</h1>
      <div className="max-w-3xl space-y-8">
        <ol className="list-decimal space-y-2 pl-6">
          <li>Put one student on each row, with headings in the first row. The portal knows these: {COLUMNS.map(({ heading }) => heading).join(', ')}. Only the first three are required.</li>
          <li>Write dates with the day first, such as 04-05-2019. Classes and sections must already exist in the portal.</li>
          <li>In Excel choose File, Save As, then “CSV UTF-8 (Comma delimited)”.</li>
          <li>Choose the file below. Nothing is saved until you have seen the check.</li>
        </ol>
        <ImportForm />
      </div>
    </main>
  )
}
