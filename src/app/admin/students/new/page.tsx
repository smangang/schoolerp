import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid, type AdmissionStatus } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import { today } from '@/lib/dates'
import { nextNumber, type StudentInput } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'
import { NewStudentForm } from './new-student-form'

export const metadata: Metadata = { title: 'Add a student' }

interface Admission {
  id: string
  reference_no: string
  applicant_name: string
  applying_class_id: string | null
  dob: string | null
  gender: string | null
  parent_name: string
  phone: string
  email: string | null
  address: string | null
  status: AdmissionStatus
}

export default async function NewStudentPage({ searchParams }: { searchParams: Promise<{ admission?: string }> }) {
  const { admission: admissionId } = await searchParams
  const supabase = await createClient()
  let admission: Admission | null = null
  if (admissionId) {
    if (!isUuid(admissionId)) notFound()
    const { data } = await supabase.from('admissions')
      .select('id, reference_no, applicant_name, applying_class_id, dob, gender, parent_name, phone, email, address, status').eq('id', admissionId).maybeSingle<Admission>()
    if (data?.status !== 'Approved') notFound()
    admission = data
  }
  const [classes, latest] = await Promise.all([
    getClassOptions(),
    supabase.rpc('latest_admission_no'),
  ])
  const student: Partial<StudentInput> = {
    // Only a suggestion: the database refuses a number that is already used.
    admission_no: (latest.data && nextNumber(latest.data)) || '',
    ...(admission && {
      full_name: admission.applicant_name, class_id: admission.applying_class_id ?? undefined, dob: admission.dob, gender: admission.gender,
      guardian_name: admission.parent_name, guardian_phone: admission.phone, guardian_email: admission.email, address: admission.address,
    }),
  }
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={admission ? `/admin/admissions/${admission.id}` : '/admin/students'} className="text-primary underline underline-offset-4">{admission ? 'Back to the application' : 'All students'}</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">Add a student</h1>
      {admission && <p className="mb-6 text-muted-foreground">Filled in from application {admission.reference_no}. Check the details and choose a section.</p>}
      <NewStudentForm admissionId={admission?.id ?? null} student={student} classes={classes} latestBirthDate={today()} />
    </main>
  )
}
