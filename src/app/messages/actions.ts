'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'
import { checkNotice, isList } from '@/lib/whatsapp-lists'

const REFUSED = { error: 'Nothing was sent. Sign in again and retry.' }

async function office() {
  const session = await getSession()
  return (session?.role === 'super_admin' || session?.role === 'accountant') && !session.mustChangePassword ? createClient() : null
}

/** `id` is made by the browser, so a second send does not write to everyone twice. */
export async function sendNotice(id: string, list: string, text: string): Promise<ActionOutcome> {
  const supabase = await office()
  if (!supabase || !isUuid(id) || !isList(list)) return REFUSED
  const checked = checkNotice(text)
  if ('error' in checked) return checked
  const { error } = await supabase.rpc('send_notice', { new_id: id, list, notice: checked.value })
  if (error?.code === 'WA001') return { error: 'Meta has not approved the wording yet. The super admin can check this under Attendance, WhatsApp messages.' }
  if (error?.code === 'WA002') return { error: 'Nobody on this list can get a message.' }
  if (error) {
    console.error('Sending a notice failed:', error.message)
    return REFUSED
  }
  revalidatePath('/messages', 'layout')
  redirect(`/messages/sent/${id}`)
}

export async function stopNotice(id: string): Promise<ActionOutcome> {
  const supabase = await office()
  if (!supabase || !isUuid(id)) return { error: 'The notice was not stopped. Sign in again and retry.' }
  const { data, error } = await supabase.rpc('stop_notice', { notice: id })
  if (error) {
    console.error('Stopping a notice failed:', error.message)
    return { error: 'The notice was not stopped. Sign in again and retry.' }
  }
  revalidatePath('/messages', 'layout')
  return data ? { done: `${data === 1 ? '1 message was' : `${data} messages were`} stopped.` } : { error: 'All messages have gone out already.' }
}
