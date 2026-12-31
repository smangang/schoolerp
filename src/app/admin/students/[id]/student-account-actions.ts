'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { createStudentAccount, deleteSignIn, findStudentAccount, officeClient, replacePassword } from '@/lib/parent-accounts'
import type { ActionOutcome } from '@/lib/use-action'

export interface StudentAccountResult extends ActionOutcome {
  /** Shown to the office once. It is not stored anywhere readable. */
  account?: { name: string; admissionNo: string; password: string }
}

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function find(student: string) {
  const supabase = await officeClient()
  const found = supabase && isUuid(student) ? await findStudentAccount(supabase, student) : null
  return supabase && found ? { supabase, found } : null
}

export async function addStudentAccount(student: string): Promise<StudentAccountResult> {
  const office = await find(student)
  if (!office) return REFUSED
  const { supabase, found } = office
  if (found.account) return { error: 'This student already has an account. Reload the page.' }
  const made = await createStudentAccount(supabase, found)
  if (!made) return { error: 'The account could not be created. Check that no other student has the same admission number in capital or small letters.' }
  revalidatePath(`/admin/students/${student}`)
  return { done: 'Account created', account: { name: found.full_name, admissionNo: found.admission_no, password: made.password } }
}

export async function resetStudentPassword(student: string): Promise<StudentAccountResult> {
  const office = await find(student)
  if (!office?.found.account) return REFUSED
  const password = await replacePassword(office.supabase, office.found.account)
  if (!password) return { error: 'The password was not changed. Try again in a moment.' }
  return { done: 'Password replaced', account: { name: office.found.full_name, admissionNo: office.found.admission_no, password } }
}

export async function removeStudentAccount(student: string): Promise<StudentAccountResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(student)) return REFUSED
  const { data: account, error } = await supabase.rpc('remove_student_account', { target_student: student })
  if (error) {
    console.error('Removing a student account failed:', error.message)
    return REFUSED
  }
  // Without its student the account opens nothing, so a failure here does no harm.
  await deleteSignIn(account)
  revalidatePath(`/admin/students/${student}`)
  return { done: 'Account removed' }
}
