'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkGrades, MAX_GRADES, MAX_REMARK } from '@/lib/exams'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'
import { checkWeights } from '@/lib/year-report'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function clientFor(...roles: string[]) {
  const session = await getSession()
  return session && !session.mustChangePassword && roles.includes(session.role ?? '') ? createClient() : null
}

function explain(error: { code?: string; message: string }, reasons: Record<string, string> = {}): ActionOutcome {
  if (error.code === 'P0001') return { error: 'The year report cards are published, so nothing was changed. The super admin can open them again.' }
  if (error.code && reasons[error.code]) return { error: reasons[error.code] }
  console.error('Saving a year report failed:', error.message)
  return REFUSED
}

export async function saveYearReport(year: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin')
  if (!supabase || !isUuid(year)) return REFUSED
  const text = (key: string) => { const value = form.get(key); return typeof value === 'string' ? value.trim() : '' }
  const checked = checkWeights([...form.keys()].filter((key) => key.startsWith('weight-') && isUuid(key.slice(7))).map((key) => ({ exam: key.slice(7), weight: text(key) })))
  if ('error' in checked) return checked
  const pass = text('pass')
  if (!/^\d{1,3}$/.test(pass) || Number(pass) > 100) return { error: 'Enter the pass mark as a whole number from 0 to 100.' }
  const grading = checkGrades(Array.from({ length: MAX_GRADES }, (_, i) => ({ grade: text(`grade-${i}`), from: text(`from-${i}`) })))
  if ('error' in grading) return grading
  const { error } = await supabase.rpc('save_year_report', { target_year: year, pass: Number(pass), rank_shown: form.get('show_rank') === 'on', new_grades: grading.grades, weights: checked.weights })
  if (error) return explain(error, { 23514: 'One of the exams was deleted. Reload the page.' })
  revalidatePath('/exams', 'layout')
  redirect(`/exams/year/${year}`)
}

export async function publishYear(year: string, publish: boolean): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin')
  if (!supabase || !isUuid(year) || typeof publish !== 'boolean') return REFUSED
  const { error } = await supabase.rpc('publish_year_report', { target_year: year, publish })
  if (error) return explain(error, { 23514: 'Every exam that counts has to be published first. Reload the page to see which is not.' })
  revalidatePath('/exams', 'layout')
  return { done: publish ? 'Year report cards published' : 'The year report can be changed again' }
}

/** `remarks` holds only what changed, and an empty one is cleared. The database decides who may save. */
export async function saveYearRemarks(year: string, section: string, remarks: Record<string, string>): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin', 'teacher')
  if (!supabase || !isUuid(year) || !isUuid(section) || !remarks || typeof remarks !== 'object') return REFUSED
  const entries = Object.entries(remarks)
  if (!entries.length || entries.length > 1000 || !entries.every(([id, body]) => isUuid(id) && typeof body === 'string')) return REFUSED
  // On the card it is one paragraph.
  const tidy = entries.map(([id, body]) => [id, body.trim().replace(/\s+/g, ' ') || null] as const)
  if (tidy.some(([, body]) => body && body.length > MAX_REMARK)) return { error: `Shorten each remark to ${MAX_REMARK} letters.` }
  const { data: saved, error } = await supabase.rpc('save_year_remarks', { target_year: year, target_section: section, entries: Object.fromEntries(tidy) })
  if (error) return explain(error, { 42501: 'Only the class teacher and the super admin write these remarks.' })
  if (!saved) return REFUSED
  revalidatePath('/exams', 'layout')
  return { done: saved < entries.length ? 'Remarks saved, without those who are no longer in this section.' : 'Remarks saved' }
}
