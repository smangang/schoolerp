'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { inTurns } from '@/lib/class-accounts'
import { byBucket, DEMO_ACCOUNTS, demoFiles } from '@/lib/demo'
import { getDemoState } from '@/lib/demo-data'
import { getSession } from '@/lib/session'
import { temporaryPassword } from '@/lib/staff'
import { removeFiles } from '@/lib/store-files'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

/** The password is shown once. It is the same for every demo account. */
export type DemoOutcome = ActionOutcome & { password?: string }

const REFUSED = { error: 'Sign in again and retry.' }
const isAdmin = async () => {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword
}
const log = (what: string, error: unknown) => console.error(`${what} failed:`, error instanceof Error ? error.message : error)
const problem = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

export async function loadDemo(): Promise<DemoOutcome> {
  if (!(await isAdmin())) return REFUSED
  const supabase = await createClient(), service = createServiceClient()
  const accounts: Record<string, string> = {}, password = temporaryPassword()
  const { files, known } = demoFiles()
  try {
    if ((await getDemoState()).loaded_at) return { error: 'The demo data is in the portal already.' }
    // Takes away sign-ins left by a loading that broke off.
    problem((await supabase.rpc('clear_demo', { also: [] })).error)
    await inTurns(DEMO_ACCOUNTS, 4, async ({ key, email }) => {
      const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true })
      if (error) throw new Error(`${key}: ${error.message}`)
      accounts[key] = data.user.id
    })
    await inTurns(files, 4, async ({ bucket, path, bytes }) => problem((await supabase.storage.from(bucket).upload(path, bytes, { contentType: 'image/png' })).error))
    problem((await supabase.rpc('load_demo', { accounts, files: known })).error)
  } catch (error) {
    log('Adding the demo data', error)
    // An answer that got lost may hide that it worked. Then the accounts are in use and stay.
    const loaded = await getDemoState().then(({ loaded_at }) => loaded_at, () => true)
    if (!loaded) {
      await Promise.all([...byBucket(known.all)].map(([bucket, paths]) => removeFiles(service, bucket, paths)))
      await supabase.rpc('clear_demo', { also: [] })
    }
    return { error: 'The demo data was not added. Nothing in the portal has changed. Try again in a moment.' }
  }
  revalidatePath('/', 'layout')
  return { done: 'The demo data is in the portal.', password }
}

export async function newDemoPassword(): Promise<DemoOutcome> {
  if (!(await isAdmin())) return REFUSED
  const service = createServiceClient(), password = temporaryPassword()
  try {
    const { accounts } = await getDemoState()
    await inTurns(accounts, 4, async ({ id }) => {
      problem((await service.auth.admin.updateUserById(id, { password })).error)
      problem((await service.rpc('end_sessions', { user_id: id })).error)
    })
  } catch (error) {
    log('Changing the demo password', error)
    return { error: 'Not every account has the new password. Try again in a moment.' }
  }
  return { done: 'Every demo account has the new password and is signed out.', password }
}

/** `also` names the students added by hand to demo classes who are to go too. */
export async function clearDemo(also: string[]): Promise<ActionOutcome> {
  if (!(await isAdmin()) || !Array.isArray(also) || !also.every(isUuid)) return REFUSED
  const { data, error } = await (await createClient()).rpc('clear_demo', { also })
  if (error) {
    revalidatePath('/admin/settings/demo')
    if (error.code === 'DM001') return { error: 'Nothing was removed. First decide about the students you added to the demo classes.' }
    log('Removing the demo data', error.message)
    return { error: 'Nothing was removed. Try again in a moment.' }
  }
  const { files, kept } = data as { files: string[]; kept: number }
  // The database has checked the right to do this, and nothing names these files any more.
  const service = createServiceClient()
  await Promise.all([...byBucket(files)].map(([bucket, paths]) => removeFiles(service, bucket, paths)))
  revalidatePath('/', 'layout')
  return { done: `The demo data is removed.${kept ? ` ${kept === 1 ? 'One demo account is' : `${kept} demo accounts are`} switched off but still listed, because real receipts, certificates or other records carry the name.` : ''}` }
}
