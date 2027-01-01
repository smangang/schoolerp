'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { getHolidays } from '@/lib/holiday-data'
import { checkLeave } from '@/lib/leave'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function clientFor(...roles: string[]) {
  const session = await getSession()
  return session && !session.mustChangePassword && roles.includes(session.role ?? '') ? createClient() : null
}

function explain(error: { code?: string; message: string }, reasons: Record<string, string>): ActionOutcome {
  if (error.code && reasons[error.code]) return { error: reasons[error.code] }
  console.error('Saving leave failed:', error.message)
  return REFUSED
}

/** `id` is made by the browser, so a second send does not ask twice. */
export async function requestLeave(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher', 'accountant', 'hr')
  if (!supabase || !isUuid(id)) return REFUSED
  const checked = checkLeave(form, undefined, await getHolidays())
  if ('error' in checked) return checked
  const { kind, starts, ends, half, reason } = checked.value
  const { error } = await supabase.rpc('request_leave', { request: id, leave_kind: kind, first_day: starts, last_day: ends, half, leave_reason: reason })
  if (error && error.code !== '23505') return explain(error, { LV001: 'You have already asked for some of these days. Withdraw that request first to change it.' })
  revalidatePath('/leave')
  return { done: 'Sent. The answer appears below.' }
}

export async function withdrawLeave(id: string): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher', 'accountant', 'hr')
  if (!supabase || !isUuid(id)) return REFUSED
  const { error } = await supabase.rpc('withdraw_leave', { request: id })
  revalidatePath('/leave')
  if (error) return explain(error, { P0002: 'This leave can no longer be withdrawn. Ask the super admin.' })
  return { done: 'Withdrawn' }
}

export async function decideLeave(id: string, approve: boolean, reply: string): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin')
  if (!supabase || !isUuid(id) || typeof approve !== 'boolean' || typeof reply !== 'string') return REFUSED
  if (reply.trim().length > 500) return { error: 'Shorten the reply to 500 letters.' }
  const { error } = await supabase.rpc('decide_leave', { request: id, approve, answer: reply })
  if (error) return explain(error, { P0002: 'This request was withdrawn in the meantime. Reload the page.', LV001: 'This person has another request for some of these days. Decide that one first.' })
  // The notice about waiting requests is on every screen. Not after a refusal, whose message would go with the request.
  revalidatePath('/', 'layout')
  return { done: approve ? 'Approved' : 'Declined' }
}
