'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { parseSectionNames, subjectCode, yearName } from '@/lib/classes'
import { isDate } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

const text = (form: FormData, key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

/** A client only for a super admin. Row-level security checks the same again. */
async function adminClient() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? createClient() : null
}
type Client = NonNullable<Awaited<ReturnType<typeof adminClient>>>

/** Explains the refusals people can cause, and logs the rest. */
function explain(error: { code?: string; message: string } | null, reasons: Record<string, string> = {}): ActionOutcome {
  if (error?.code && reasons[error.code]) return { error: reasons[error.code] }
  if (error) console.error('Saving class setup failed:', error.message)
  return REFUSED
}

function finish(done?: string): ActionOutcome {
  revalidatePath('/admin/classes', 'layout')
  return { done }
}

/** Null for "nobody", undefined when the choice is not a teacher who can sign in. */
async function readTeacher(supabase: Client, form: FormData, current?: string | null): Promise<string | null | undefined> {
  const id = text(form, 'teacher_id')
  if (!id) return null
  if (!isUuid(id)) return undefined
  if (id === current) return id
  const { data } = await supabase.from('profiles').select('id').eq('id', id).eq('role', 'teacher').eq('is_active', true).maybeSingle()
  return data ? id : undefined
}
const NOT_A_TEACHER = { error: 'That account is not an active teacher. Reload the page and choose again.' }

// Classes -------------------------------------------------------------------

export async function saveClass(id: string | null, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || (id && !isUuid(id))) return REFUSED
  const name = text(form, 'name')
  const after = text(form, 'after')
  if (!name || name.length > 60) return { error: 'Enter the class name, up to 60 characters.' }
  if (after && !isUuid(after)) return REFUSED
  const { data, error } = await supabase.rpc('save_class', { target: id, class_name: name, after_class: after || null })
  if (error) return explain(error, { 23505: `There is already a class called ${name}.`, P0002: 'This class was deleted. Go back to the list.' })
  if (id) return finish('Class saved')
  revalidatePath('/admin/classes', 'layout')
  redirect(`/admin/classes/${data}`)
}

export async function deleteClass(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  // The database would blank the class on these applications instead of stopping.
  const { count, error: countError } = await supabase.from('admissions').select('id', { count: 'exact', head: true }).eq('applying_class_id', id)
  if (countError) return explain(countError)
  if (count) return { error: `${count === 1 ? 'An application is' : `${count} applications are`} for this class, so it cannot be deleted.` }
  const { data, error } = await supabase.from('classes').delete().eq('id', id).select('id')
  if (error || !data.length) return explain(error, { 23503: 'This class is in use. Delete its sections and subjects first. A class with students or fees cannot be deleted.' })
  revalidatePath('/admin/classes', 'layout')
  redirect('/admin/classes')
}

// Sections ------------------------------------------------------------------

export async function addSections(classId: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(classId)) return REFUSED
  const names = parseSectionNames(String(form.get('names') ?? ''))
  if (!names.length) return { error: 'Enter at least one section, such as A.' }
  if (names.length > 26 || names.some((name) => name.length > 30)) return { error: 'Use up to 26 sections with names up to 30 characters.' }
  const { error } = await supabase.from('sections').insert(names.map((section_name) => ({ class_id: classId, section_name })))
  if (error) return explain(error, { 23505: 'This class already has one of these sections. Nothing was added.' })
  return finish(names.length === 1 ? `Section ${names[0]} added` : `${names.length} sections added`)
}

export async function saveSection(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const section_name = text(form, 'name')
  const seats = text(form, 'capacity')
  if (!section_name || section_name.length > 30) return { error: 'Enter the section name, up to 30 characters.' }
  if (seats && !(/^\d{1,3}$/.test(seats) && Number(seats) > 0)) return { error: 'Enter the seats as a number from 1 to 999, or leave it empty.' }
  const { data: before } = await supabase.from('sections').select('class_teacher_id').eq('id', id).maybeSingle()
  if (!before) return { error: 'This section was deleted. Reload the page.' }
  const class_teacher_id = await readTeacher(supabase, form, before.class_teacher_id)
  if (class_teacher_id === undefined) return NOT_A_TEACHER
  const { data, error } = await supabase
    .from('sections').update({ section_name, class_teacher_id, capacity: seats ? Number(seats) : null }).eq('id', id).select('id')
  if (error || !data.length) return explain(error, { 23505: `This class already has a section ${section_name}.` })
  return finish(`Section ${section_name} saved`)
}

export async function deleteSection(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const { data: homework } = await supabase.from('homework').select('attachment_paths').eq('section_id', id).neq('attachment_paths', '{}')
  const { data, error } = await supabase.from('sections').delete().eq('id', id).select('section_name')
  if (error || !data.length) return explain(error, { 23503: 'This section has students, attendance or marks, so it cannot be deleted. Move its students first.' })
  // Its homework went with it, and the files have to follow.
  const files = (homework ?? []).flatMap(({ attachment_paths }) => attachment_paths as string[])
  if (files.length) {
    const { error: left } = await supabase.storage.from('homework').remove(files)
    if (left) console.error('Removing homework files failed:', left.message)
  }
  return finish(`Section ${data[0].section_name} deleted`)
}

// Subjects ------------------------------------------------------------------

/** For a new subject, id is null. */
export async function saveSubject(classId: string, id: string | null, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(classId) || (id && !isUuid(id))) return REFUSED
  const name = text(form, 'name')
  const type = text(form, 'type')
  if (!name || name.length > 100) return { error: 'Enter the subject name, up to 100 characters.' }
  if (type !== 'Theory' && type !== 'Practical') return REFUSED
  const code = text(form, 'code').toUpperCase() || subjectCode(name, type)
  if (!code || code.length > 20) return { error: 'Enter a short code for this subject, such as MAT.' }
  let current: string | null = null
  if (id) {
    const { data: before } = await supabase.from('subjects').select('teacher_id').eq('id', id).eq('class_id', classId).maybeSingle()
    if (!before) return { error: 'This subject was deleted. Reload the page.' }
    current = before.teacher_id
  }
  const teacher_id = await readTeacher(supabase, form, current)
  if (teacher_id === undefined) return NOT_A_TEACHER
  const row = { name, code, type, teacher_id }
  const { data, error } = id
    ? await supabase.from('subjects').update(row).eq('id', id).select('id')
    : await supabase.from('subjects').insert({ ...row, class_id: classId }).select('id')
  if (error || !data.length) return explain(error, { 23505: `Another subject in this class has the code ${code}. Enter a different code.` })
  return finish(`${name} ${id ? 'saved' : 'added'}`)
}

export async function deleteSubject(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const { data, error } = await supabase.from('subjects').delete().eq('id', id).select('name')
  if (error || !data.length) return explain(error, { 23503: 'This subject is used in the timetable, an exam, homework or a quiz, so it cannot be deleted.' })
  return finish(`${data[0].name} deleted`)
}

/** Copies the list, not the teachers: they usually differ from class to class. */
export async function copySubjects(classId: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  const from = text(form, 'from')
  if (!supabase || !isUuid(classId)) return REFUSED
  if (!isUuid(from) || from === classId) return { error: 'Choose the class to copy from.' }
  const [source, existing] = await Promise.all([
    supabase.from('subjects').select('name, code, type').eq('class_id', from),
    supabase.from('subjects').select('code').eq('class_id', classId),
  ])
  if (source.error || existing.error) return explain(source.error ?? existing.error)
  const taken = new Set(existing.data.map(({ code }) => code.toLowerCase()))
  const rows = source.data.filter(({ code }) => !taken.has(code.toLowerCase())).map((row) => ({ ...row, class_id: classId }))
  if (!rows.length) return { error: 'There is nothing new to copy from that class.' }
  const { error } = await supabase.from('subjects').insert(rows)
  if (error) return explain(error, { 23505: 'The subjects changed while copying. Try again.' })
  return finish(rows.length === 1 ? '1 subject copied' : `${rows.length} subjects copied`)
}

// School years --------------------------------------------------------------

/** For a new year, id is null. The first one becomes the current year. */
export async function saveYear(id: string | null, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || (id && !isUuid(id))) return REFUSED
  const start_date = text(form, 'start_date')
  const end_date = text(form, 'end_date')
  if (!isDate(start_date) || !isDate(end_date)) return { error: 'Choose both dates.' }
  const days = (Date.parse(end_date) - Date.parse(start_date)) / 86_400_000
  if (days < 30 || days > 550) return { error: 'Check the dates. The last day should be about a year after the first.' }

  const { data: years, error: readError } = await supabase.from('academic_years').select('id, name, start_date, end_date')
  if (readError) return explain(readError)
  const clash = years.find((year) => year.id !== id && year.start_date <= end_date && year.end_date >= start_date)
  if (clash) return { error: `These dates overlap with ${clash.name}.` }

  const row = { name: yearName(start_date, end_date), start_date, end_date }
  const { data, error } = id
    ? await supabase.from('academic_years').update(row).eq('id', id).select('id')
    : await supabase.from('academic_years').insert({ ...row, is_current: !years.length }).select('id')
  if (error || !data.length) return explain(error, { 23505: `There is already a school year called ${row.name}.` })
  return finish(`${row.name} ${id ? 'saved' : 'added'}`)
}

export async function makeCurrentYear(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const { error } = await supabase.rpc('set_current_year', { target: id })
  return error ? explain(error, { P0002: 'This school year was deleted. Reload the page.' }) : finish('Current school year changed')
}

export async function deleteYear(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const { data, error } = await supabase.from('academic_years').delete().eq('id', id).eq('is_current', false).select('name')
  if (error || !data.length) return explain(error, { 23503: 'This school year has exams or fees, so it cannot be deleted.' })
  return finish(`${data[0].name} deleted`)
}
