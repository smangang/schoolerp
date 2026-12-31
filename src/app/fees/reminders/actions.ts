'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

export async function sendReminders(students: string[]): Promise<ActionOutcome> {
  const session = await getSession()
  const refused = { error: 'No reminders were sent. Sign in again and retry.' }
  if (!(session?.role === 'super_admin' || session?.role === 'accountant') || session.mustChangePassword) return refused
  if (!Array.isArray(students) || !students.length || students.length > 10_000 || !students.every(isUuid)) return refused
  const { data, error } = await (await createClient()).rpc('queue_fee_reminders', { chosen: students })
  if (error?.code === 'P0002') return { error: 'Meta has not approved the wording yet. The super admin can check this under Attendance, WhatsApp messages.' }
  if (error) {
    console.error('Queueing fee reminders failed:', error.message)
    return refused
  }
  revalidatePath('/fees', 'layout')
  if (!data) return { error: 'Nobody was reminded. They have paid or were reminded in the meantime.' }
  return { done: `${data === 1 ? '1 reminder is' : `${data} reminders are`} on the way. They go out between 7 am and 8 pm.` }
}
