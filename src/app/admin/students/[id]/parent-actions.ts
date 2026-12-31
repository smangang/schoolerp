'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { mobileEmail, parseParent } from '@/lib/sign-in'
import { temporaryPassword } from '@/lib/staff'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export interface ParentResult {
  error?: string
  done?: string
  /** Shown to the office once. It is not stored anywhere readable. */
  account?: { name: string; mobile: string; password: string }
  /** The number already belongs to this parent. Sent again with `confirmed`, the student is added to them. */
  existing?: { id: string; name: string; children: string[] }
}

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

/** Acts as the signed-in person, so the database checks the right to do this as well. */
async function officeClient() {
  const session = await getSession()
  return (session?.role === 'super_admin' || session?.role === 'accountant') && !session.mustChangePassword ? createClient() : null
}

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

  const password = temporaryPassword()
  const service = createServiceClient()
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    console.error('Creating a parent sign-in failed:', error.message)
    return { error: 'The account could not be created. Reload the page and try again.' }
  }
  const { error: linkError } = await supabase.rpc('add_parent', { account: data.user.id, target_student: student, relation: relationship, new_name: full_name, new_phone: mobile })
  if (linkError) {
    await service.auth.admin.deleteUser(data.user.id)
    return refuse(linkError)
  }
  revalidatePath(`/admin/students/${student}`)
  return { account: { name: full_name, mobile, password } }
}

export async function resetParentPassword(parent: { id: string; name: string; mobile: string }): Promise<ParentResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(parent.id)) return REFUSED
  // Also makes sure that this is a parent. Marked first: a failure after this leaves the old
  // password with a forced change, never a temporary password that can be kept.
  const { error } = await supabase.rpc('expect_new_password', { account: parent.id })
  if (error) return refuse(error)
  const password = temporaryPassword()
  const service = createServiceClient()
  const { error: passwordError } = await service.auth.admin.updateUserById(parent.id, { password })
  if (passwordError) {
    console.error('Resetting a password failed:', passwordError.message)
    return { error: 'The password was not changed. Try again in a moment.' }
  }
  const { error: sessionError } = await service.rpc('end_sessions', { user_id: parent.id })
  if (sessionError) console.error('Signing an account out failed:', sessionError.message)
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
