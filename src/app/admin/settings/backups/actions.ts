'use server'
import { revalidatePath } from 'next/cache'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

export async function requestBackup(): Promise<ActionOutcome> {
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword) return { error: 'Sign in again and retry.' }
  const { error } = await (await createClient()).rpc('request_backup')
  if (error) {
    console.error('Asking for a backup failed:', error.message)
    return { error: 'The backup was not started. Try again in a moment.' }
  }
  revalidatePath('/admin/settings/backups')
  return { done: 'Backup asked for' }
}
