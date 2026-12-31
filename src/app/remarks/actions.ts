'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { checkRemark } from '@/lib/remarks'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function staffSession() {
  const session = await getSession()
  return session && !session.mustChangePassword && ['super_admin', 'teacher'].includes(session.role ?? '') ? session : null
}

/** `id` is made by the browser, so a second send does not add the remark twice. */
export async function addRemark(id: string, student: string, form: FormData): Promise<ActionOutcome> {
  if (!(await staffSession()) || !isUuid(id) || !isUuid(student)) return REFUSED
  const checked = checkRemark(form)
  if ('error' in checked) return checked
  const { error } = await (await createClient()).from('student_remarks').insert({ id, student_id: student, ...checked })
  if (error?.code === '42501') return { error: 'You no longer teach this student.' }
  if (error && error.code !== '23505') {
    console.error('Saving a remark failed:', error.message)
    return REFUSED
  }
  revalidatePath('/remarks', 'layout')
  return { done: checked.shared ? 'Saved. The student and the parents can read it now.' : 'Saved for the school only' }
}

export async function deleteRemark(id: string): Promise<ActionOutcome> {
  if (!(await staffSession()) || !isUuid(id)) return REFUSED
  const { data, error } = await (await createClient()).from('student_remarks').delete().eq('id', id).select('id')
  if (error || !data.length) {
    if (error) console.error('Deleting a remark failed:', error.message)
    return REFUSED
  }
  revalidatePath('/remarks', 'layout')
  return { done: 'Remark deleted' }
}
