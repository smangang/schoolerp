import 'server-only'
import { planAccounts, wantedEmails, type AccountPlan, type ClassStudent } from '@/lib/class-accounts'
import type { StudentAccountRow } from '@/lib/parent-accounts'
import type { createClient } from '@/lib/supabase/server'

/** The students of a section, and what "Make accounts" would do for them now. */
export async function readSection(supabase: Awaited<ReturnType<typeof createClient>>, section: string): Promise<{ students: ClassStudent[]; plan: AccountPlan }> {
  const { data, error } = await supabase.rpc('class_parents', { target_section: section })
  if (error) throw new Error(`Reading the parents of a section failed: ${error.message}`)
  const students = data as ClassStudent[]
  const { data: existing, error: findError } = await supabase.rpc('find_parents', { addresses: wantedEmails(students) })
  if (findError) throw new Error(`Looking up parents failed: ${findError.message}`)
  return { students, plan: planAccounts(students, existing) }
}

export async function readStudents(supabase: Awaited<ReturnType<typeof createClient>>, section: string): Promise<StudentAccountRow[]> {
  const { data, error } = await supabase.rpc('student_accounts', { target_section: section })
  if (error) throw new Error(`Reading the accounts of a section failed: ${error.message}`)
  return data
}
