'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getYear } from '@/app/fees/data'
import { isUuid } from '@/lib/admission-form'
import { CERTIFICATE_TYPES, checkFields, type CertificateDetails, type CertificateType } from '@/lib/certificates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

interface Record {
  full_name: string
  admission_no: string
  dob: string | null
  guardian_name: string | null
  status: string
  classes: { name: string }
  sections: { section_name: string } | null
}

/** `id` is made once by the browser, so a second send does not make a second certificate. */
export async function issueCertificate(id: string, student: string, type: CertificateType, form: FormData): Promise<ActionOutcome> {
  const session = await getSession()
  if (!['super_admin', 'accountant'].includes(session?.role ?? '') || session!.mustChangePassword) return REFUSED
  if (!isUuid(id) || !isUuid(student) || !CERTIFICATE_TYPES.includes(type)) return REFUSED
  const checked = checkFields(type, (key) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  })
  if ('error' in checked) return checked
  const supabase = await createClient()
  const [{ data }, year] = await Promise.all([
    supabase.from('students').select('full_name, admission_no, dob, guardian_name, status, classes(name), sections(section_name)').eq('id', student).maybeSingle<Record>(),
    getYear(),
  ])
  if (!data) return REFUSED
  if (type === 'TC' && !data.dob) return { error: 'Add the date of birth to the student’s record first.' }
  const printed: CertificateDetails = {
    name: data.full_name, admission_no: data.admission_no, dob: data.dob, guardian: data.guardian_name, year: year?.name ?? null, studying: data.status === 'Active',
    class_name: [data.classes.name, data.sections?.section_name].filter(Boolean).join(' '), fields: checked.fields,
  }
  const { error } = await supabase.rpc('issue_certificate', { new_id: id, target_student: student, kind: type, printed })
  if (error?.code === 'P0001') return { error: 'This student has already left the school. Reload the page.' }
  if (error) {
    console.error('Making a certificate failed:', error.message)
    return REFUSED
  }
  revalidatePath('/admin/students', 'layout')
  redirect(`/admin/students/certificates/${id}`)
}

export async function cancelCertificate(id: string, form: FormData): Promise<ActionOutcome> {
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword || !isUuid(id)) return REFUSED
  const reason = String(form.get('reason') ?? '').trim().slice(0, 200)
  if (!reason) return { error: 'Write why the certificate is cancelled.' }
  const { error } = await (await createClient()).rpc('cancel_certificate', { target: id, reason })
  if (error?.code === 'P0002') return { error: 'This certificate is already cancelled.' }
  if (error) {
    console.error('Cancelling a certificate failed:', error.message)
    return REFUSED
  }
  revalidatePath('/admin/students', 'layout')
  return { done: 'Certificate cancelled' }
}
