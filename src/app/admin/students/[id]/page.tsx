import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import type { StudentInput, StudentStatus } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'
import { StudentSwitch } from '@/app/attendance/messages/whatsapp-forms'
import { FeeSummary } from './fee-summary'
import { AttendanceSummary } from './attendance-summary'
import { Papers } from './papers'
import { Remarks } from './remarks'
import { ParentAccounts } from './parent-accounts'
import { StudentAccount } from './student-account'
import { MeritLine, Ranks } from './ranks'
import { EditStudent } from './edit-student'

export const metadata: Metadata = { title: 'Student' }

export type StudentRecord = StudentInput & { id: string; status: StudentStatus; photo_path: string | null; admission_id: string | null; whatsapp_off: boolean }

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const [{ data }, classes, session] = await Promise.all([
    (await createClient()).from('students')
      .select('id, full_name, admission_no, class_id, section_id, roll_no, dob, gender, blood_group, guardian_name, guardian_phone, guardian_email, address, status, photo_path, admission_id, whatsapp_off')
      .eq('id', id).maybeSingle<StudentRecord>(),
    getClassOptions(),
    getSession(),
  ])
  if (!data) notFound()
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/students" className="text-primary underline underline-offset-4">All students</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{data.full_name}</h1>
      <div className="mb-6"><MeritLine studentId={id} /></div>
      <EditStudent student={data} classes={classes} latestBirthDate={today()} canDelete={session?.role === 'super_admin'}>
        <ParentAccounts student={data} />
        <StudentAccount studentId={id} active={data.status === 'Active'} />
        <Ranks studentId={id} />
        <Papers studentId={id} status={data.status} />
        <FeeSummary studentId={id} />
        <AttendanceSummary studentId={id} />
        {data.status === 'Active' && <StudentSwitch student={id} on={!data.whatsapp_off} />}
        {session?.role === 'super_admin' && <Remarks studentId={id} />}
      </EditStudent>
    </main>
  )
}
