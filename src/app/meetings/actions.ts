'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkMeeting } from '@/lib/meetings'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const SLOT = /^\d{2}:\d{2}$/

async function clientFor(...roles: string[]) {
  const session = await getSession()
  return session && !session.mustChangePassword && roles.includes(session.role ?? '') ? createClient() : null
}

function explain(error: { code?: string; message: string }, reasons: Record<string, string>): ActionOutcome {
  if (error.code && reasons[error.code]) return { error: reasons[error.code] }
  console.error('Saving a meeting failed:', error.message)
  return REFUSED
}

/** `id` is made by the browser, so a second send does not add the meeting twice. */
export async function saveMeeting(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin')
  if (!supabase || !isUuid(id)) return REFUSED
  const checked = checkMeeting(form)
  if ('error' in checked) return checked
  const { title, note, day, starts, ends, minutes, classes } = checked.value
  if (!classes.every(isUuid)) return REFUSED
  const { error } = await supabase.rpc('save_meeting', { target_meeting: id, new_title: title, new_note: note, day, first_time: starts, last_time: ends, minutes, class_ids: classes })
  if (error) return explain(error, { 23514: 'This day has already passed.', MT001: 'Times are already booked, so only the title and the note can change. To change the rest, delete the meeting and add it again.' })
  revalidatePath('/', 'layout')
  redirect(`/meetings/${id}`)
}

export async function deleteMeeting(id: string): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin')
  if (!supabase || !isUuid(id)) return REFUSED
  const { data, error } = await supabase.from('meetings').delete().eq('id', id).select('id')
  if (error) return explain(error, {})
  if (!data.length) return REFUSED
  revalidatePath('/', 'layout')
  redirect('/meetings')
}

/** `student` is empty to keep the time free. */
export async function holdSlot(meeting: string, teacher: string, slot: string, student: string): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin', 'teacher')
  if (!supabase || !isUuid(meeting) || !isUuid(teacher) || !SLOT.test(slot) || !(student === '' || isUuid(student))) return REFUSED
  const { error } = await supabase.rpc('hold_slot', { target_meeting: meeting, target_teacher: teacher, slot, ...(student && { target_student: student }) })
  if (error) return explain(error, {
    23505: error.message.includes('meeting_bookings_student') ? 'This student is already booked at another time. Reload the page.' : 'A parent has just booked this time. Reload the page.',
    23514: 'This can no longer be booked. Reload the page.', P0002: 'This meeting is over.',
  })
  revalidatePath('/meetings', 'layout')
  return { done: student ? 'Booked' : 'Kept free' }
}

export async function freeSlot(meeting: string, teacher: string, slot: string): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin', 'teacher')
  if (!supabase || !isUuid(meeting) || !isUuid(teacher) || !SLOT.test(slot)) return REFUSED
  const { error } = await supabase.rpc('free_slot', { target_meeting: meeting, target_teacher: teacher, slot })
  if (error) return explain(error, { P0002: 'Nothing is booked at this time any more. Reload the page.' })
  revalidatePath('/meetings', 'layout')
  return { done: 'This time can be booked again' }
}
