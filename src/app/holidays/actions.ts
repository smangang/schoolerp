'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { checkHoliday } from '@/lib/holidays'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function adminClient() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? createClient() : null
}

/** Adds a holiday, or changes the one with this id. */
export async function saveHoliday(id: string | null, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || (id !== null && !isUuid(id))) return REFUSED
  const checked = checkHoliday(form)
  if ('error' in checked) return checked
  const table = supabase.from('holidays')
  const { data, error } = await (id ? table.update(checked.value).eq('id', id) : table.insert(checked.value)).select('id')
  if (error?.code === '23P01') return { error: 'Some of these days are already in another holiday. Change that one instead.' }
  if (error) {
    console.error('Saving a holiday failed:', error.message)
    return REFUSED
  }
  if (!data.length) return { error: 'This holiday has been deleted. Reload the page.' }
  // Attendance, leave and the notices about lessons all depend on it.
  revalidatePath('/', 'layout')
  return { done: id ? 'Saved' : `${checked.value.name} added` }
}

export async function deleteHoliday(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const { error } = await supabase.from('holidays').delete().eq('id', id)
  if (error) {
    console.error('Deleting a holiday failed:', error.message)
    return REFUSED
  }
  revalidatePath('/', 'layout')
  return { done: 'Deleted' }
}
