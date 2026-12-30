import type { Metadata } from 'next'
import { NewStaffForm } from './new-staff-form'

export const metadata: Metadata = { title: 'Add a staff member' }

export default function NewStaffPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-6 text-3xl font-bold">Add a staff member</h1>
      <NewStaffForm />
    </main>
  )
}
