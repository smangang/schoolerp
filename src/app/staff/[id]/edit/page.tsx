import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ROLES } from '@/app/admin/staff/roles'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import type { StaffRole } from '@/lib/staff-roles'
import { createClient } from '@/lib/supabase/server'
import { getStaff } from '../../data'
import { RecordForm } from '../../record-form'
import { openRecord, RecordFrame } from '../frame'
import { DeleteRecord } from './delete-record'

export const metadata: Metadata = { title: 'Change a staff record' }

export default async function EditRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { person, own } = await openRecord(id)
  if (own) redirect(`/staff/${id}`)
  const supabase = await createClient()
  const [session, { accounts }, slips, advances, account] = await Promise.all([
    getSession(), getStaff(),
    supabase.from('payslips').select('id', { count: 'exact', head: true }).eq('employee_id', id),
    supabase.from('staff_advances').select('id', { count: 'exact', head: true }).eq('employee_id', id),
    person.profile_id ? supabase.from('profiles').select('id, full_name, role, phone').eq('id', person.profile_id).maybeSingle<{ id: string; full_name: string; role: StaffRole; phone: string | null }>() : null,
  ])
  const error = slips.error ?? advances.error ?? account?.error
  if (error) throw new Error(`Reading a staff record failed: ${error.message}`)
  const current = account?.data && { id: account.data.id, name: account.data.full_name, role: account.data.role, phone: account.data.phone }
  const choices = [...(current ? [current] : []), ...accounts].filter((one) => session?.role === 'super_admin' || one.id !== session?.id)
    .map(({ id, name, role, phone }) => ({ id, name, label: ROLES[role]?.label ?? 'Staff', phone, teaching: role === 'teacher' }))
  return (
    <RecordFrame person={person} own={own} tab="">
      <RecordForm accounts={choices} now={today()} saved={person} />
      {!slips.count && !advances.count && <DeleteRecord employee={id} name={person.full_name} />}
    </RecordFrame>
  )
}
