'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { inTurns, notSignedIn } from '@/lib/class-accounts'
import { createParent, officeClient, replacePassword } from '@/lib/parent-accounts'
import { signInName } from '@/lib/sign-in'
import { readSection } from './data'

export interface Slip { name: string; mobile: string; password: string; children: string[] }
export interface SlipResult {
  error?: string
  /** Shown once. The passwords are not stored anywhere readable. */
  slips?: Slip[]
  /** Students added to an account that a brother or sister already had. */
  joined?: number
  /** Names for whom it did not work. */
  failed?: string[]
}

const REFUSED = { error: 'Nothing was changed. Sign in again and retry.' }
/** Hashing a password keeps the sign-in service busy, so a class is done a few at a time. */
const AT_ONCE = 4

export async function makeClassAccounts(section: string): Promise<SlipResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(section)) return REFUSED
  // Worked out again here: the page may be old.
  const { plan } = await readSection(supabase, section)
  const failed: string[] = []
  const link = async (account: string, student: { id: string; full_name: string }) => {
    const { error } = await supabase.rpc('add_parent', { account, target_student: student.id, relation: 'Guardian' })
    if (error) {
      console.error('Linking a parent failed:', error.message)
      failed.push(student.full_name)
    }
    return !error
  }

  const joined = await inTurns(plan.join, AT_ONCE, ({ account, student }) => link(account, student))
  const slips = await inTurns(plan.make, AT_ONCE, async ({ mobile, name, students: [first, ...others] }): Promise<Slip | null> => {
    const made = await createParent(supabase, { full_name: name, mobile, relationship: 'Guardian' }, first.id)
    if (!made) {
      failed.push(first.full_name, ...others.map(({ full_name }) => full_name))
      return null
    }
    const children = [first.full_name]
    for (const other of others) if (await link(made.id, other)) children.push(other.full_name)
    return { name, mobile, password: made.password, children }
  })
  revalidatePath('/admin/students/parent-accounts')
  return { slips: slips.filter((slip) => slip !== null), joined: joined.filter(Boolean).length, failed }
}

/** For slips that were lost or never printed. The old ones stop working. */
export async function remakeSlips(section: string): Promise<SlipResult> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(section)) return REFUSED
  const { students } = await readSection(supabase, section)
  const failed: string[] = []
  const slips = await inTurns(notSignedIn(students), AT_ONCE, async ({ id, full_name, email, children }): Promise<Slip | null> => {
    const password = await replacePassword(supabase, id)
    if (!password) failed.push(full_name)
    return password ? { name: full_name, mobile: signInName(email), password, children } : null
  })
  revalidatePath('/admin/students/parent-accounts')
  return { slips: slips.filter((slip) => slip !== null), failed }
}
