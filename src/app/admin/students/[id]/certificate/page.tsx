import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAccount, getYear } from '@/app/fees/data'
import { isUuid } from '@/lib/admission-form'
import { CERTIFICATE_LABEL, CERTIFICATE_TYPES } from '@/lib/certificates'
import { formatDate, today } from '@/lib/dates'
import { money } from '@/lib/fees'
import { createClient } from '@/lib/supabase/server'
import { CertificateForm } from './certificate-form'

export const metadata: Metadata = { title: 'Make a certificate' }

export default async function MakeCertificatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string | string[] }> }) {
  const [{ id }, { type: asked }] = await Promise.all([params, searchParams])
  const type = CERTIFICATE_TYPES.find((known) => known === asked)
  if (!isUuid(id) || !type) notFound()
  const supabase = await createClient()
  const [{ data: student }, account, year] = await Promise.all([
    supabase.from('students').select('dob, guardian_name, class_id').eq('id', id).maybeSingle(),
    getAccount(id), getYear(),
  ])
  if (!student || !account) notFound()

  // Whatever the portal already knows is filled in. All of it can be changed.
  const known: Record<string, string> = { conduct: type === 'TC' ? 'Good' : 'good' }
  if (type === 'TC') {
    const days = () => supabase.from('attendance').select('*', { count: 'exact', head: true }).eq('student_id', id).gte('date', year!.start_date).lte('date', year!.end_date)
    const [subjects, marked, came] = await Promise.all([
      supabase.from('subjects').select('name').eq('class_id', student.class_id).order('name'),
      year ? days() : null, year ? days().in('status', ['Present', 'Late']) : null,
    ])
    Object.assign(known, {
      father: student.guardian_name ?? '', nationality: 'Indian', last_class: account.class_name, applied: today(), left: today(),
      subjects: [...new Set(subjects.data?.map(({ name }) => name))].join(', ').slice(0, 200),
      dues: account.balance ? `${money(account.balance)} not paid` : 'All paid',
    })
    if (marked?.count) Object.assign(known, { working_days: String(marked.count), present_days: String(came?.count ?? 0) })
  }

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/admin/students/${id}`} className="text-primary underline underline-offset-4">{account.full_name}</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">{CERTIFICATE_LABEL[type]} for {account.full_name}</h1>
      <p className="mb-6 max-w-2xl text-muted-foreground">
        {account.class_name}, admission number {account.admission_no}, {student.dob ? `born ${formatDate(student.dob)}` : 'no date of birth recorded'}{student.guardian_name && `, child of ${student.guardian_name}`}. If any of this is wrong, correct the student’s record first.
      </p>
      {type === 'TC' && account.balance > 0 && <p className="mb-6 max-w-2xl border-l-4 border-wait bg-card px-4 py-3"><strong>{money(account.balance)} is still owed.</strong> <Link href={`/fees/student/${id}`} className="text-primary underline underline-offset-4">Open the fee account</Link></p>}
      {type === 'TC' && !student.dob ? <p className="font-semibold text-wait">Add the date of birth to the student’s record. A transfer certificate needs it.</p> : <CertificateForm student={id} name={account.full_name} type={type} known={known} />}
    </main>
  )
}
