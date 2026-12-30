'use server'
import { redirect } from 'next/navigation'
import { createRateLimit } from '@/lib/rate-limit'
import { getSession } from '@/lib/session'
import { passwordFits } from '@/lib/staff'
import { createClient, createServiceClient, isPassword } from '@/lib/supabase/server'

const allowAttempt = createRateLimit(10, 15 * 60_000)

export async function changePassword(form: FormData): Promise<{ error: string }> {
  const session = await getSession()
  if (!session?.role) return { error: 'Sign in again and retry.' }
  const [current, next, repeat] = ['current', 'next', 'repeat'].map((key) => String(form.get(key) ?? ''))
  if (!passwordFits(next)) return { error: 'Use 10 to 72 characters for the new password.' }
  if (next !== repeat) return { error: 'The two new passwords are different.' }
  if (next === current) return { error: 'Choose a password that is different from the current one.' }
  if (!allowAttempt(session.id)) return { error: 'Too many attempts. Wait 15 minutes and try again.' }
  if (!(await isPassword(session.email, current))) return { error: 'The current password is not right.' }

  const service = createServiceClient()
  const { error } = await service.auth.admin.updateUserById(session.id, { password: next })
  if (error) {
    console.error('Changing a password failed:', error.message)
    return { error: 'The password was not changed. Try again in a moment.' }
  }
  const { error: markError } = await service.from('profiles').update({ must_change_password: false }).eq('id', session.id)
  if (markError) {
    console.error('Clearing the password mark failed:', markError.message)
    return { error: 'The new password is saved, but the server is busy. Sign in again with the new password.' }
  }
  // A changed password ends every session, so other devices are signed out. This one signs in again.
  await service.rpc('end_sessions', { user_id: session.id })
  const { error: signInError } = await (await createClient()).auth.signInWithPassword({ email: session.email, password: next })
  redirect(signInError ? '/login' : '/portal')
}
