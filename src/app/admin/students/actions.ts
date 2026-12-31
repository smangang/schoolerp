'use server'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid, type AdmissionDocument, type AdmissionStatus } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import { detectFileType } from '@/lib/file-type'
import { deleteSignIn, findStudentAccount } from '@/lib/parent-accounts'
import { getSession } from '@/lib/session'
import { studentEmail } from '@/lib/sign-in'
import { checkImport, decodeCsv, MAX_IMPORT_BYTES, readImport, type ImportCheck } from '@/lib/student-import'
import { checkStudent, STUDENT_STATUSES, type StudentStatus } from '@/lib/students'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

async function officeClient() {
  const session = await getSession()
  return (session?.role === 'super_admin' || session?.role === 'accountant') && !session.mustChangePassword ? createClient() : null
}
type Client = NonNullable<Awaited<ReturnType<typeof officeClient>>>

function explain(error: { code?: string; message: string } | null): ActionOutcome {
  if (error?.code === '23505') {
    if (error.message.includes('roll_no')) return { error: 'Another student in this section has that roll number.' }
    if (error.message.includes('admission_id')) return { error: 'This application has already been added as a student.' }
    return { error: 'Another student has that admission number.' }
  }
  if (error?.code === '23503') return { error: 'That class or section no longer exists. Reload the page and choose again.' }
  if (error) console.error('Saving a student failed:', error.message)
  return REFUSED
}

function readForm(form: FormData) {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  }
  const { problems, value } = checkStudent({
    full_name: text('full_name'), admission_no: text('admission_no'), roll_no: text('roll_no'), dob: text('dob'), gender: text('gender'),
    blood_group: text('blood_group'), guardian_name: text('guardian_name'), guardian_phone: text('guardian_phone'),
    guardian_email: text('guardian_email'), address: text('address'),
  })
  // The class and section are one choice on the form.
  const [class_id, section_id = ''] = text('place').split('|')
  if (!isUuid(class_id) || (section_id && !isUuid(section_id))) problems.push('Choose the class.')
  return problems.length ? { error: problems[0] } : { row: { ...value, class_id, section_id: section_id || null } }
}

export async function addStudent(admissionId: string | null, form: FormData): Promise<ActionOutcome> {
  const supabase = await officeClient()
  if (!supabase || (admissionId && !isUuid(admissionId))) return REFUSED
  const read = readForm(form)
  if ('error' in read) return read
  let documents: AdmissionDocument[] = []
  if (admissionId) {
    const { data } = await supabase.from('admissions').select('status, documents_json').eq('id', admissionId)
      .maybeSingle<{ status: AdmissionStatus; documents_json: AdmissionDocument[] }>()
    if (data?.status !== 'Approved') return { error: 'Set the application to Approved first.' }
    documents = data.documents_json
  }
  const { data, error } = await supabase.from('students').insert({ ...read.row, admission_id: admissionId }).select('id').single<{ id: string }>()
  if (error) return explain(error)
  const photo = documents.find(({ key, path }) => key === 'photo' && !path.endsWith('.pdf'))
  if (photo) await copyAdmissionPhoto(supabase, data.id, photo.path)
  revalidatePath('/admin', 'layout')
  redirect(`/admin/students/${data.id}`)
}

/** Saves some typing. The student is already added, so a failure here is only logged. */
async function copyAdmissionPhoto(supabase: Client, studentId: string, path: string) {
  const { data, error } = await supabase.storage.from('admissions').download(path)
  const result = error ? { error: error.message } : await storePhoto(supabase, studentId, new Uint8Array(await data.arrayBuffer()))
  if (result.error) console.error('Copying the photo from an application failed:', result.error)
}

export async function updateStudent(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const read = readForm(form)
  if ('error' in read) return read
  const status = form.get('status') as StudentStatus
  if (!STUDENT_STATUSES.includes(status)) return REFUSED
  const before = await findStudentAccount(supabase, id)
  const { data, error } = await supabase.from('students').update({ ...read.row, status }).eq('id', id).select('id')
  if (error || !data.length) return explain(error)
  revalidatePath('/admin/students', 'layout')
  // The student signs in with the admission number, so a new number has to work there too.
  const email = studentEmail(read.row.admission_no)
  if (before?.account && email !== studentEmail(before.admission_no)) {
    const { error: signInError } = await createServiceClient().auth.admin.updateUserById(before.account, { email, email_confirm: true })
    if (signInError) {
      console.error('Changing a student sign-in failed:', signInError.message)
      return { error: `The record is saved, but the student still signs in with ${before.admission_no}. Remove their account and create it again.` }
    }
  }
  return { done: 'Saved' }
}

export async function deleteStudent(id: string): Promise<ActionOutcome> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const own = await findStudentAccount(supabase, id)
  const { data, error } = await supabase.from('students').delete().eq('id', id).select('photo_path')
  if (error?.code === '23503') return { error: 'This student has attendance, marks, fees or certificates, so the record is kept. Change the status instead.' }
  if (error || !data.length) return REFUSED
  if (own?.account) await deleteSignIn(own.account)
  if (data[0].photo_path) await removePhoto(supabase, data[0].photo_path)
  revalidatePath('/admin/students', 'layout')
  redirect('/admin/students')
}

// Photos --------------------------------------------------------------------

async function removePhoto(supabase: Client, path: string) {
  const { error } = await supabase.storage.from('students').remove([path])
  if (error) console.error('Removing a student photo failed:', error.message)
}

async function storePhoto(supabase: Client, id: string, bytes: Uint8Array): Promise<ActionOutcome> {
  const type = detectFileType(bytes)
  if (!type || type.ext === 'pdf') return { error: 'Use a JPG, PNG or WebP photo.' }
  const { data: before } = await supabase.from('students').select('photo_path').eq('id', id).maybeSingle()
  if (!before) return REFUSED
  const bucket = supabase.storage.from('students')
  const path = `${id}/photo-${randomUUID()}.${type.ext}`
  const { error: uploadError } = await bucket.upload(path, bytes, { contentType: type.mime })
  if (uploadError) {
    console.error('Saving a student photo failed:', uploadError.message)
    return { error: 'The photo could not be saved. Try again in a moment.' }
  }
  const { data, error } = await supabase.from('students').update({ photo_path: path }).eq('id', id).select('id')
  if (error || !data.length) {
    await removePhoto(supabase, path)
    return REFUSED
  }
  if (before.photo_path) await removePhoto(supabase, before.photo_path)
  return { done: 'Photo saved' }
}

export async function savePhoto(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await officeClient()
  const file = form.get('photo')
  if (!supabase || !isUuid(id)) return REFUSED
  if (!(file instanceof File) || !file.size) return { error: 'Choose a photo.' }
  if (file.size > MAX_PHOTO_BYTES) return { error: 'The photo is larger than 5 MB.' }
  const result = await storePhoto(supabase, id, new Uint8Array(await file.arrayBuffer()))
  revalidatePath('/admin/students', 'layout')
  return result
}

// Import --------------------------------------------------------------------

export interface ImportSummary {
  error?: string
  problems: ImportCheck['problems']
  problemCount: number
  skipped: number
  ignored: string[]
  ready: number
  classes: { name: string; count: number }[]
  sample: { admission_no: string; full_name: string; place: string; dob: string | null; guardian_phone: string | null }[]
  imported?: boolean
}

/** Checks the file, and with `save` also adds the students. It adds all of them or none. */
export async function importStudents(form: FormData, save: boolean): Promise<ImportSummary> {
  const empty = { problems: [], problemCount: 0, skipped: 0, ignored: [], ready: 0, classes: [], sample: [] }
  const supabase = await officeClient()
  if (!supabase) return { ...empty, ...REFUSED }
  const file = form.get('file')
  if (!(file instanceof File) || !file.size) return { ...empty, error: 'Choose a file.' }
  if (file.size > MAX_IMPORT_BYTES) return { ...empty, error: 'The file is larger than 2 MB. Split it into smaller files.' }
  const bytes = new Uint8Array(await file.arrayBuffer())
  // Excel's own formats are a zip archive (PK) or an older binary file.
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    return { ...empty, error: 'This is an Excel workbook. In Excel choose File, Save As, then “CSV UTF-8 (Comma delimited)”, and choose that file here.' }
  }
  const read = readImport(decodeCsv(bytes))
  if (!('body' in read)) return { ...empty, error: read.error }

  const [classes, known] = await Promise.all([getClassOptions(), supabase.rpc('student_import_lookup', { numbers: read.numbers })])
  if (known.error) {
    console.error('Checking an import failed:', known.error.message)
    return { ...empty, error: 'The file could not be checked. Try again in a moment.' }
  }
  const check = checkImport(read, classes, known.data)
  const names = new Map(classes.map(({ id, name }) => [id, name]))
  const sections = new Map(classes.flatMap(({ sections }) => sections.map(({ id, section_name }) => [id, section_name] as const)))
  const summary: ImportSummary = {
    problems: check.problems.slice(0, 100),
    problemCount: check.problems.length,
    skipped: check.skipped,
    ignored: check.ignored,
    ready: check.rows.length,
    classes: classes.map(({ id, name }) => ({ name, count: check.rows.filter((row) => row.class_id === id).length })).filter(({ count }) => count),
    sample: check.rows.slice(0, 5).map((row) => ({
      admission_no: row.admission_no, full_name: row.full_name, dob: row.dob, guardian_phone: row.guardian_phone,
      place: [names.get(row.class_id), row.section_id && sections.get(row.section_id)].filter(Boolean).join(' '),
    })),
  }
  if (!save || check.problems.length || !check.rows.length) return summary

  const { error } = await supabase.from('students').insert(check.rows)
  if (error) return { ...summary, error: `No students were added. ${explain(error).error}` }
  revalidatePath('/admin/students', 'layout')
  return { ...summary, imported: true }
}
