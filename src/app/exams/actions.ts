'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkGrades, checkPapers, MAX_GRADES, MAX_MARKS, MAX_REMARK, parseMark, type Mark, type PaperInput } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const PUBLISHED = { error: 'The results are published, so nothing was changed. The super admin can open the marks again.' }

const text = (form: FormData, key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

async function adminClient() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? createClient() : null
}

function explain(error: { code?: string; message: string } | null, reasons: Record<string, string> = {}): ActionOutcome {
  if (error?.code === 'P0001') return PUBLISHED
  if (error?.code && reasons[error.code]) return { error: reasons[error.code] }
  if (error) console.error('Saving an exam failed:', error.message)
  return REFUSED
}

function readBasics(form: FormData): { name: string; term: string; pass: number } | { error: string } {
  const name = text(form, 'name'), term = text(form, 'term'), pass = text(form, 'pass')
  if (!name || name.length > 80) return { error: 'Enter the name of the exam, up to 80 letters.' }
  if (!term || term.length > 40) return { error: 'Enter the term, up to 40 letters.' }
  if (!/^\d{1,3}$/.test(pass) || Number(pass) > 100) return { error: 'Enter the pass mark as a whole number from 0 to 100.' }
  return { name, term, pass: Number(pass) }
}
const SAME_NAME = 'This school year already has an exam with that name and term.'

export async function createExam(form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase) return REFUSED
  const basics = readBasics(form)
  if ('error' in basics) return basics
  const maximum = parseMark(text(form, 'max'), MAX_MARKS)
  if (!maximum) return { error: `Enter the maximum marks, from 1 to ${MAX_MARKS}.` }
  const classes = form.getAll('classes').filter((id): id is string => typeof id === 'string' && isUuid(id))
  if (!classes.length) return { error: 'Tick the classes that take this exam.' }
  const { data, error } = await supabase.rpc('create_exam', { exam_name: basics.name, exam_term: basics.term, pass: basics.pass, maximum, class_ids: classes })
  if (error) return explain(error, { 23505: SAME_NAME, P0002: 'Set the current school year under Classes first.' })
  revalidatePath('/exams', 'layout')
  redirect(`/exams/${data}`)
}

export async function saveSettings(exam: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(exam)) return REFUSED
  const basics = readBasics(form)
  if ('error' in basics) return basics
  const checked = checkGrades(Array.from({ length: MAX_GRADES }, (_, i) => ({ grade: text(form, `grade-${i}`), from: text(form, `from-${i}`) })))
  if ('error' in checked) return checked
  const { data, error } = await supabase.from('exams')
    .update({ name: basics.name, term: basics.term, pass_percent: basics.pass, show_rank: form.get('show_rank') === 'on', grades: checked.grades })
    .eq('id', exam).eq('results_published', false).select('id')
  if (error) return explain(error, { 23505: SAME_NAME })
  if (!data.length) return PUBLISHED
  revalidatePath('/exams', 'layout')
  return { done: 'Exam saved' }
}

export async function deleteExam(exam: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(exam)) return REFUSED
  const { data, error } = await supabase.from('exams').delete().eq('id', exam).eq('results_published', false).select('id')
  if (error) return explain(error, { 23503: 'This exam has marks, so it cannot be deleted.' })
  if (!data.length) return PUBLISHED
  revalidatePath('/exams', 'layout')
  redirect('/exams')
}

export async function savePapers(exam: string, classId: string, papers: PaperInput[]): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(exam) || !isUuid(classId) || !Array.isArray(papers) || papers.length > 100) return REFUSED
  if (!papers.every((paper) => paper && isUuid(paper.subject) && [paper.max, paper.date, paper.start, paper.end].every((value) => typeof value === 'string'))) return REFUSED
  const { data } = await supabase.from('subjects').select('id, name').eq('class_id', classId)
  const checked = checkPapers(papers, Object.fromEntries((data ?? []).map(({ id, name }) => [id, name])))
  if ('error' in checked) return checked
  const { error } = await supabase.rpc('save_papers', { target_exam: exam, target_class: classId, list: checked.papers })
  if (error) return explain(error, {
    23503: 'A subject you unticked already has marks. Clear its marks first, or keep it in the exam.',
    23514: 'A student already has more marks than one of the new maximums. Correct the marks first.',
  })
  revalidatePath('/exams', 'layout')
  return { done: 'Papers saved' }
}

/** `marks` holds only what changed, and null clears a mark. The database decides who may save. */
export async function saveMarks(exam: string, section: string, subject: string, marks: Record<string, Mark | null>): Promise<ActionOutcome> {
  const session = await getSession()
  if (!session || session.mustChangePassword || !['super_admin', 'teacher'].includes(session.role ?? '')) return REFUSED
  if (![exam, section, subject].every((id) => isUuid(id)) || !marks || typeof marks !== 'object') return REFUSED
  const entries = Object.entries(marks)
  const valid = ([id, mark]: [string, Mark | null]) => isUuid(id) && (mark === null || (mark?.status === 'Marked'
    ? typeof mark.marks === 'number' && parseMark(String(mark.marks), MAX_MARKS) !== null
    : ['Absent', 'Exempt'].includes(mark?.status) && mark.marks === null))
  if (!entries.length || entries.length > 1000 || !entries.every(valid)) return REFUSED
  const { data: saved, error } = await (await createClient()).rpc('save_marks', { target_exam: exam, target_subject: subject, target_section: section, entries: marks })
  if (error) return explain(error, { 23514: 'The maximum marks of this paper have changed. Reload the page.' })
  if (!saved) return REFUSED
  revalidatePath('/exams', 'layout')
  const left = entries.length - saved
  return { done: left ? `Marks saved. ${left === 1 ? '1 student is' : `${left} students are`} no longer in this section and ${left === 1 ? 'was' : 'were'} left out.` : 'Marks saved' }
}

/** `remarks` holds only what changed, and an empty one is cleared. The database decides who may save. */
export async function saveExamRemarks(exam: string, section: string, remarks: Record<string, string>): Promise<ActionOutcome> {
  const session = await getSession()
  if (!session || session.mustChangePassword || !['super_admin', 'teacher'].includes(session.role ?? '')) return REFUSED
  if (!isUuid(exam) || !isUuid(section) || !remarks || typeof remarks !== 'object') return REFUSED
  const entries = Object.entries(remarks)
  if (!entries.length || entries.length > 1000 || !entries.every(([id, body]) => isUuid(id) && typeof body === 'string')) return REFUSED
  // On the card it is one paragraph.
  const tidy = entries.map(([id, body]) => [id, body.trim().replace(/\s+/g, ' ') || null] as const)
  if (tidy.some(([, body]) => body && body.length > MAX_REMARK)) return { error: `Shorten each remark to ${MAX_REMARK} letters.` }
  const { data: saved, error } = await (await createClient()).rpc('save_exam_remarks', { target_exam: exam, target_section: section, entries: Object.fromEntries(tidy) })
  if (error) return explain(error, { 42501: 'Only the class teacher and the super admin write these remarks.' })
  if (!saved) return REFUSED
  revalidatePath('/exams', 'layout')
  const left = entries.length - saved
  return { done: left ? `Remarks saved. ${left === 1 ? '1 student is' : `${left} students are`} no longer in this section and ${left === 1 ? 'was' : 'were'} left out.` : 'Remarks saved' }
}

export async function setPublished(exam: string, published: boolean): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(exam) || typeof published !== 'boolean') return REFUSED
  const { data, error } = await supabase.from('exams').update({ results_published: published }).eq('id', exam).select('id')
  if (error || !data.length) return explain(error, { YR001: 'This exam counts for the year report cards, which are published. Open the year again first.' })
  revalidatePath('/exams', 'layout')
  return { done: published ? 'Results published' : 'Marks can be changed again' }
}
