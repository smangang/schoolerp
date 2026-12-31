import 'server-only'
import { mobileEmail, type Relationship } from './sign-in'
import { temporaryPassword } from './staff'
import { getSession } from './session'
import { createClient, createServiceClient } from './supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** Acts as the signed-in person, so the database checks the right to manage parents as well. */
export async function officeClient(): Promise<Client | null> {
  const session = await getSession()
  return (session?.role === 'super_admin' || session?.role === 'accountant') && !session.mustChangePassword ? createClient() : null
}

/** Makes a sign-in with its profile, linked to one student. Null when any part failed, and then nothing is left behind. */
export async function createParent(supabase: Client, parent: { full_name: string; mobile: string; relationship: Relationship }, student: string): Promise<{ id: string; password: string } | null> {
  const password = temporaryPassword()
  const service = createServiceClient()
  const { data, error } = await service.auth.admin.createUser({ email: mobileEmail(parent.mobile), password, email_confirm: true })
  if (error) {
    console.error('Creating a parent sign-in failed:', error.message)
    return null
  }
  const { error: linkError } = await supabase.rpc('add_parent', { account: data.user.id, target_student: student, relation: parent.relationship, new_name: parent.full_name, new_phone: parent.mobile })
  if (linkError) {
    console.error('Creating a parent profile failed:', linkError.message)
    await service.auth.admin.deleteUser(data.user.id)
    return null
  }
  return { id: data.user.id, password }
}

/** A new temporary password for a parent, who is signed out everywhere. Null when it was not changed. */
export async function replacePassword(supabase: Client, parent: string): Promise<string | null> {
  // Also makes sure that this is a parent. Marked first: a failure after this leaves the old
  // password with a forced change, never a temporary password that can be kept.
  const { error } = await supabase.rpc('expect_new_password', { account: parent })
  if (error) {
    console.error('Resetting a parent password failed:', error.message)
    return null
  }
  const password = temporaryPassword()
  const service = createServiceClient()
  const { error: passwordError } = await service.auth.admin.updateUserById(parent, { password })
  if (passwordError) {
    console.error('Resetting a parent password failed:', passwordError.message)
    return null
  }
  const { error: sessionError } = await service.rpc('end_sessions', { user_id: parent })
  if (sessionError) console.error('Signing an account out failed:', sessionError.message)
  return password
}
