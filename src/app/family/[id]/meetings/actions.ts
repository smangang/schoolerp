'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const CLOSED = 'Booking has closed. Please call the school.'

async function parentClient() {
  const session = await getSession()
  return session?.role === 'parent' && !session.mustChangePassword ? createClient() : null
}

/** Books a time, or moves the one this child already has with the teacher. */
export async function bookSlot(meeting: string, teacher: string, student: string, slot: string): Promise<ActionOutcome> {
  const supabase = await parentClient()
  if (!supabase || ![meeting, teacher, student].every(isUuid) || typeof slot !== 'string') return REFUSED
  if (!/^\d{2}:\d{2}$/.test(slot)) return { error: 'Choose a time.' }
  const { error } = await supabase.rpc('book_slot', { target_meeting: meeting, target_teacher: teacher, target_student: student, slot })
  // Shows what is still free, whatever happened.
  revalidatePath(`/family/${student}`, 'layout')
  if (!error) return { done: 'Booked' }
  if (error.code === '23505') return { error: error.message.includes('meeting_bookings_parent') ? 'You meet another teacher at this time. Choose another one.' : 'Somebody has just taken this time. Choose another one.' }
  if (error.code === 'P0002') return { error: CLOSED }
  if (error.code === 'MT002') return { error: 'This teacher is away that day.' }
  if (error.code === '23514') return { error: 'The school has changed this meeting. Choose again.' }
  console.error('Booking a meeting failed:', error.message)
  return REFUSED
}

export async function cancelSlot(meeting: string, teacher: string, student: string): Promise<ActionOutcome> {
  const supabase = await parentClient()
  if (!supabase || ![meeting, teacher, student].every(isUuid)) return REFUSED
  const { error } = await supabase.rpc('cancel_slot', { target_meeting: meeting, target_teacher: teacher, target_student: student })
  revalidatePath(`/family/${student}`, 'layout')
  if (!error) return { done: 'Cancelled' }
  if (error.code === 'P0002') return { error: CLOSED }
  console.error('Cancelling a meeting failed:', error.message)
  return REFUSED
}
