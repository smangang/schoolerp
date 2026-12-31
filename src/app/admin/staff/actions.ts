'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { parseStaff, temporaryPassword } from '@/lib/staff'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { StaffAccount } from './roles'

export interface StaffResult {
  error?: string
  /** Shown to the super admin once. It is not stored anywhere readable. */
  password?: string
}

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const EMAIL_TAKEN = { error: 'Another account already uses this email.' }

async function currentAdmin() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? session : null
}

/** Only staff: parents and students are not managed from these screens. */
async function findStaff(id: string): Promise<StaffAccount | null> {
  if (!isUuid(id)) return null
  const { data } = await (await createClient()).rpc('staff_accounts').eq('id', id).maybeSingle<StaffAccount>()
  return data
}

export async function createStaff(form: FormData): Promise<StaffResult> {
  if (!(await currentAdmin())) return REFUSED
  const parsed = parseStaff(form)
  if ('error' in parsed) return parsed
  const { email, ...profile } = parsed.value

  const password = temporaryPassword()
  const service = createServiceClient()
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    if (error.code === 'email_exists') return EMAIL_TAKEN
    console.error('Creating a staff sign-in failed:', error.message)
    return { error: 'The account could not be created. Try again in a moment.' }
  }
  // As the signed-in admin, so the database checks the right to do this as well.
  const { error: profileError } = await (await createClient())
    .from('profiles').insert({ id: data.user.id, ...profile, must_change_password: true })
  if (profileError) {
    console.error('Creating a staff profile failed:', profileError.message)
    await service.auth.admin.deleteUser(data.user.id)
    return REFUSED
  }
  revalidatePath('/admin/staff')
  return { password }
}

export async function updateStaff(id: string, form: FormData): Promise<StaffResult> {
  const admin = await currentAdmin()
  const before = admin && (await findStaff(id))
  if (!before) return REFUSED
  // Your own role is fixed, so its field is not on the form.
  if (id === admin.id) form.set('role', before.role)
  const parsed = parseStaff(form)
  if ('error' in parsed) return parsed
  const { email, ...profile } = parsed.value

  const service = createServiceClient()
  const emailChanged = email !== before.email
  if (emailChanged) {
    const { data: taken } = await service.rpc('email_in_use', { address: email, except_user: id })
    if (taken) return EMAIL_TAKEN
    const { error } = await service.auth.admin.updateUserById(id, { email, email_confirm: true })
    if (error) {
      console.error('Changing a sign-in email failed:', error.message)
      return REFUSED
    }
  }
  const { data, error } = await (await createClient()).from('profiles').update(profile).eq('id', id).select('id')
  if (error || !data.length) {
    if (error) console.error('Saving a staff profile failed:', error.message)
    if (emailChanged) await service.auth.admin.updateUserById(id, { email: before.email, email_confirm: true })
    return REFUSED
  }
  revalidatePath('/admin/staff')
  return {}
}

export async function setStaffActive(id: string, active: boolean): Promise<StaffResult> {
  const admin = await currentAdmin()
  if (!admin || id === admin.id || !(await findStaff(id))) return REFUSED
  // From this moment every row-level security policy refuses the account.
  const { data, error } = await (await createClient())
    .from('profiles').update({ is_active: active === true }).eq('id', id).select('id')
  if (error || !data.length) return REFUSED
  if (!active) await endSessions(id)
  revalidatePath('/admin/staff')
  return {}
}

export async function resetStaffPassword(id: string): Promise<StaffResult> {
  const admin = await currentAdmin()
  if (!admin || id === admin.id || !(await findStaff(id))) return REFUSED
  // Marked first: a failure after this leaves the old password with a forced change,
  // never a temporary password that can be kept.
  const { data, error } = await (await createClient())
    .from('profiles').update({ must_change_password: true }).eq('id', id).select('id')
  if (error || !data.length) return REFUSED
  const password = temporaryPassword()
  const { error: passwordError } = await createServiceClient().auth.admin.updateUserById(id, { password })
  if (passwordError) {
    console.error('Resetting a password failed:', passwordError.message)
    return { error: 'The password was not changed. Try again in a moment.' }
  }
  await endSessions(id)
  revalidatePath('/admin/staff')
  return { password }
}

async function endSessions(id: string) {
  const { error } = await createServiceClient().rpc('end_sessions', { user_id: id })
  if (error) console.error('Signing an account out failed:', error.message)
}
