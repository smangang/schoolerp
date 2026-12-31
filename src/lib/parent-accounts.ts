import 'server-only'
import { mobileEmail, studentEmail, type Relationship } from './sign-in'
import { temporaryPassword } from './staff'
import { getSession } from './session'
import { createClient, createServiceClient } from './supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** Acts as the signed-in person, so the database checks the right to manage parents as well. */
export async function officeClient(): Promise<Client | null> {
  const session = await getSession()
  return (session?.role === 'super_admin' || session?.role === 'accountant') && !session.mustChangePassword ? createClient() : null
}

interface NewSignIn { id: string; password: string }

/** Makes a sign-in, and with `link` its profile. Null when either failed, and then nothing is left behind. */
async function createSignIn(email: string, link: (account: string) => PromiseLike<{ error: { message: string } | null }>): Promise<NewSignIn | null> {
  const password = temporaryPassword()
  const service = createServiceClient()
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    console.error('Creating a sign-in failed:', error.message)
    return null
  }
  const { error: linkError } = await link(data.user.id)
  if (linkError) {
    console.error('Creating a profile failed:', linkError.message)
    await service.auth.admin.deleteUser(data.user.id)
    return null
  }
  return { id: data.user.id, password }
}

/** A parent's account, linked to one student. */
export const createParent = (supabase: Client, parent: { full_name: string; mobile: string; relationship: Relationship }, student: string) =>
  createSignIn(mobileEmail(parent.mobile), (account) => supabase.rpc('add_parent', { account, target_student: student, relation: parent.relationship, new_name: parent.full_name, new_phone: parent.mobile }))

/** A student's own account. */
export const createStudentAccount = (supabase: Client, student: { id: string; admission_no: string }) =>
  createSignIn(studentEmail(student.admission_no), (account) => supabase.rpc('add_student_account', { account, target_student: student.id }))

/** One student as the student_accounts function returns them. */
export interface StudentAccountRow { id: string; full_name: string; admission_no: string; account: string | null; last_sign_in_at: string | null }

/** The student's own account, or null. The database makes sure that it is a student's and nobody else's. */
export async function findStudentAccount(supabase: Client, student: string): Promise<StudentAccountRow | null> {
  const { data, error } = await supabase.rpc('student_accounts', { target_student: student }).maybeSingle<StudentAccountRow>()
  if (error) throw new Error(`Reading a student's account failed: ${error.message}`)
  return data
}

export async function deleteSignIn(account: string): Promise<void> {
  const { error } = await createServiceClient().auth.admin.deleteUser(account)
  if (error) console.error('Deleting a sign-in failed:', error.message)
}

/** A new temporary password for a parent or student, who is signed out everywhere. Null when it was not changed. */
export async function replacePassword(supabase: Client, account: string): Promise<string | null> {
  // Also makes sure that this is a parent or a student. Marked first: a failure after this leaves the old
  // password with a forced change, never a temporary password that can be kept.
  const { error } = await supabase.rpc('expect_new_password', { account })
  if (error) {
    console.error('Resetting a password failed:', error.message)
    return null
  }
  const password = temporaryPassword()
  const service = createServiceClient()
  const { error: passwordError } = await service.auth.admin.updateUserById(account, { password })
  if (passwordError) {
    console.error('Resetting a password failed:', passwordError.message)
    return null
  }
  const { error: sessionError } = await service.rpc('end_sessions', { user_id: account })
  if (sessionError) console.error('Signing an account out failed:', sessionError.message)
  return password
}
