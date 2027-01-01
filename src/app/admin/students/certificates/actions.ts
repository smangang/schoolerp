'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getYear } from '@/app/fees/data'
import { isUuid } from '@/lib/admission-form'
import { checkFields, SINGLE_TYPES, type CertificateDetails, type CertificateType } from '@/lib/certificates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getMerit } from '../merit/data'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

interface Person {
  full_name: string
  admission_no: string
  dob: string | null
  guardian_name: string | null
  status: string
  classes: { name: string }
  sections: { section_name: string } | null
}

const PERSON = 'full_name, admission_no, dob, guardian_name, status, classes(name), sections(section_name)'
const detailsOf = (data: Person, year: string | null, fields: Record<string, string>): CertificateDetails => ({
  name: data.full_name, admission_no: data.admission_no, dob: data.dob, guardian: data.guardian_name, year, studying: data.status === 'Active',
  class_name: [data.classes.name, data.sections?.section_name].filter(Boolean).join(' '), fields,
})

/** `id` is made once by the browser, so a second send does not make a second certificate. */
export async function issueCertificate(id: string, student: string, type: CertificateType, form: FormData): Promise<ActionOutcome> {
  const session = await getSession()
  if (!['super_admin', 'accountant'].includes(session?.role ?? '') || session!.mustChangePassword) return REFUSED
  if (!isUuid(id) || !isUuid(student) || !SINGLE_TYPES.some((known) => known === type)) return REFUSED
  const checked = checkFields(type, (key) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  })
  if ('error' in checked) return checked
  const supabase = await createClient()
  const [{ data }, year] = await Promise.all([
    supabase.from('students').select(PERSON).eq('id', student).maybeSingle<Person>(),
    getYear(),
  ])
  if (!data) return REFUSED
  if (type === 'TC' && !data.dob) return { error: 'Add the date of birth to the student’s record first.' }
  const printed = detailsOf(data, year?.name ?? null, checked.fields)
  const { error } = await supabase.rpc('issue_certificate', { new_id: id, target_student: student, kind: type, printed })
  if (error?.code === 'P0001') return { error: 'This student has already left the school. Reload the page.' }
  if (error) {
    console.error('Making a certificate failed:', error.message)
    return REFUSED
  }
  revalidatePath('/admin/students', 'layout')
  redirect(`/admin/students/certificates/${id}`)
}

const MOST_TOGETHER = 300, AT_ONCE = 100

/** Makes one certificate for each student, all or none, and opens the list to print them. `ids` come from the browser for the same reason as above. */
async function issueTogether(type: 'Event' | 'Merit', batch: string, ids: Record<string, string>, year: string | null, fieldsOf: (student: string) => { fields: Record<string, string>; class_name?: string }): Promise<ActionOutcome> {
  const students = Object.keys(ids)
  const supabase = await createClient(), people: (Person & { id: string })[] = []
  // In parts, because the students are named in the address of the request.
  for (let i = 0; i < students.length; i += AT_ONCE) {
    const { data, error } = await supabase.from('students').select(`id, ${PERSON}`).in('id', students.slice(i, i + AT_ONCE)).returns<(Person & { id: string })[]>()
    if (error) console.error('Reading students for certificates failed:', error.message)
    people.push(...(data ?? []))
  }
  if (people.length !== students.length) return { error: 'A student was not found. Reload the page.' }
  const byId = new Map(people.map((person) => [person.id, person]))
  const entries = students.map((student) => {
    const { fields, class_name } = fieldsOf(student)
    const details = detailsOf(byId.get(student)!, year, fields)
    return { id: ids[student], student, printed: class_name ? { ...details, class_name } : details }
  })
  const { error } = await supabase.rpc('issue_certificates', { new_batch: batch, kind: type, entries })
  if (error?.code === 'P0001') return { error: 'The list of merit students has changed. Reload the page.' }
  if (error?.code === '23505') return { error: 'One of these students has this certificate already. Reload the page.' }
  if (error) {
    console.error('Making certificates failed:', error.message)
    return REFUSED
  }
  revalidatePath('/admin/students', 'layout')
  redirect(`/admin/students/certificates?batch=${batch}`)
}

async function mayIssue(batch: string, ids: Record<string, string>) {
  const session = await getSession()
  const list = ids && typeof ids === 'object' ? Object.entries(ids).flat() : []
  return ['super_admin', 'accountant'].includes(session?.role ?? '') && !session!.mustChangePassword && isUuid(batch) && list.length > 0 && list.length <= MOST_TOGETHER * 2 && list.every(isUuid)
}

/** `awards` says what each student is honoured for. */
export async function issueEventCertificates(batch: string, ids: Record<string, string>, awards: Record<string, string>, form: FormData): Promise<ActionOutcome> {
  if (!(await mayIssue(batch, ids)) || !awards || typeof awards !== 'object') return REFUSED
  const fields: Record<string, Record<string, string>> = {}
  for (const student of Object.keys(ids)) {
    const checked = checkFields('Event', (key) => {
      const value = key === 'award' ? awards[student] : form.get(key)
      return typeof value === 'string' ? value.trim() : ''
    })
    if ('error' in checked) return checked
    fields[student] = checked.fields
  }
  const year = await getYear()
  return issueTogether('Event', batch, ids, year?.name ?? null, (student) => ({ fields: fields[student] }))
}

export async function issueMeritCertificates(year: string, batch: string, ids: Record<string, string>): Promise<ActionOutcome> {
  if (!(await mayIssue(batch, ids)) || !isUuid(year)) return REFUSED
  const merit = await getMerit(year)
  if (!merit) return REFUSED
  const rows = new Map(merit.classes.flatMap(({ name, size, students }) => students.map((row) => [row.id, { ...row, class_name: `${name} ${row.section}`, size }] as const)))
  if (!Object.keys(ids).every((student) => rows.has(student))) return { error: 'The list of merit students has changed. Reload the page.' }
  return issueTogether('Merit', batch, ids, merit.year, (student) => {
    const { rank, score, size, class_name } = rows.get(student)!
    return { class_name, fields: { rank: String(rank), score: String(score), class_size: String(size) } }
  })
}

export async function setMeritCount(year: string, count: number): Promise<ActionOutcome> {
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword || !isUuid(year) || ![3, 4, 5].includes(count)) return REFUSED
  const { error } = await (await createClient()).rpc('set_merit_count', { target_year: year, how_many: count })
  if (error) {
    console.error('Setting the number of merit students failed:', error.message)
    return REFUSED
  }
  revalidatePath('/admin/students', 'layout')
  return { done: `The first ${count} ranks of each class are merit students now.` }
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
