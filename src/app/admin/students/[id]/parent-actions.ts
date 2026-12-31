'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { createParent, officeClient, replacePassword } from '@/lib/parent-accounts'
import { mobileEmail, parseParent } from '@/lib/sign-in'
import { createServiceClient } from '@/lib/supabase/server'

export interface ParentResult {
  error?: string
  done?: string
  /** Shown to the office once. It is not stored anywhere readable. */
  account?: { name: string; mobile: string; password: string }
  /** The number already belongs to this parent. Sent again with `confirmed`, the student is added to them. */
  existing?: { id: string; name: string; children: string[] }
}

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

export async function addParent(student: string, confirmed: string | null, form: FormData): Promise<ParentResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(student)) return REFUSED
  const parsed = parseParent(form)
  if ('error' in parsed) return parsed
  const { full_name, mobile, relationship } = parsed.value
  const email = mobileEmail(mobile)

  const { data: found, error: findError } = await supabase.rpc('find_parent', { address: email }).maybeSingle<{ id: string; full_name: string; children: string[] }>()
  if (findError) return refuse(findError)
  if (found) {
    if (confirmed !== found.id) return { existing: { id: found.id, name: found.full_name, children: found.children } }
    const { error } = await supabase.rpc('add_parent', { account: found.id, target_student: student, relation: relationship })
    if (error) return refuse(error)
    revalidatePath(`/admin/students/${student}`)
    return { done: `Added to the account of ${found.full_name}. They sign in as before.` }
  }

  const made = await createParent(supabase, { full_name, mobile, relationship }, student)
  if (!made) return { error: 'The account could not be created. Reload the page and try again.' }
  revalidatePath(`/admin/students/${student}`)
  return { account: { name: full_name, mobile, password: made.password } }
}

export async function resetParentPassword(parent: { id: string; name: string; mobile: string }): Promise<ParentResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(parent.id)) return REFUSED
  const password = await replacePassword(supabase, parent.id)
  if (!password) return { error: 'The password was not changed. Try again in a moment.' }
  return { account: { name: parent.name, mobile: parent.mobile, password } }
}

export async function removeParent(student: string, parent: string): Promise<ParentResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(student) || !isUuid(parent)) return REFUSED
  const { data: last, error } = await supabase.rpc('remove_parent', { account: parent, target_student: student })
  if (error) return refuse(error)
  // Without a child the account opens nothing, so a failure here does no harm.
  if (last) {
    const { error: deleteError } = await createServiceClient().auth.admin.deleteUser(parent)
    if (deleteError) console.error('Deleting a parent sign-in failed:', deleteError.message)
  }
  revalidatePath(`/admin/students/${student}`)
  return { done: 'Removed' }
}

function refuse(error: { message: string }): ParentResult {
  console.error('Changing a parent account failed:', error.message)
  return REFUSED
}
