'use server'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { cloudName } from '@/lib/backups'
import { explain, getCloud, listCloud, restartUpload } from '@/lib/cloud-backup'
import { HEADER, keyFits, newRecoveryKey, readRecoveryKey } from '@/lib/cloud-file'
import { isExternalRequest } from '@/lib/network'
import { getStart, isBucketName, putSmall, readR2Host, removeFile, type R2Access } from '@/lib/r2'
import { sealSecret } from '@/lib/secret-box'
import { getSession } from '@/lib/session'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const NO_ACCESS = { error: 'Save the access to Cloudflare R2 first.' }

async function isAdmin() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword
}
const log = (what: string, error: unknown) => console.error(`${what} failed:`, error instanceof Error ? error.message : error)

async function save(changes: Record<string, unknown>, done: string): Promise<ActionOutcome> {
  // Row-level security lets only a super admin match the row.
  const { data, error } = await (await createClient()).from('system_settings').update({ cloud_backup_error: null, ...changes }).not('id', 'is', null).select('id')
  if (error || !data.length) {
    if (error) log('Saving the cloud settings', error)
    return REFUSED
  }
  restartUpload()
  revalidatePath('/admin/settings/backups')
  return { done }
}

export async function saveAccess(form: FormData): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  const text = (name: string) => String(form.get(name) ?? '').trim()
  const host = readR2Host(text('account'))
  if (!host) return { error: 'The account ID has 32 letters and digits. You can also paste the S3 address that Cloudflare shows.' }
  if (!isBucketName(text('bucket'))) return { error: 'Enter the bucket’s name exactly as in Cloudflare. It has small letters, digits and hyphens only.' }
  if (!/^\S{16,200}$/.test(text('key_id')) || !/^\S{16,200}$/.test(text('secret'))) return { error: 'Paste the Access Key ID and the Secret Access Key that Cloudflare shows together.' }
  const access: R2Access = { host, bucket: text('bucket'), keyId: text('key_id'), secret: text('secret') }

  let copies
  try {
    copies = await listCloud(access)
    // A key that can only read would be noticed too late.
    await putSmall(access, 'school-erp-check', Buffer.from('The School ERP portal made this file to check its access.')).catch((error) => {
      // Locked since an earlier check, so writing works.
      if (error?.status !== 409) throw error
    })
    await removeFile(access, 'school-erp-check')
  } catch (error) {
    log('Trying the access to Cloudflare R2', error)
    return { error: explain(error) }
  }

  const before = await getCloud()
  const moved = before.access?.host !== access.host || before.access.bucket !== access.bucket
  const fresh = !before.recoveryKey && !copies.length ? newRecoveryKey() : null
  const outcome = await save({
    cloud_backup_host: access.host, cloud_backup_bucket: access.bucket, cloud_backup_key_id: access.keyId, cloud_backup_secret: sealSecret(access.secret),
    ...(fresh && { cloud_backup_recovery_key: sealSecret(fresh) }),
  }, fresh || before.recoveryKey ? 'Access saved.' : 'Access saved. This bucket already holds backups, so enter their recovery key.')
  if (!outcome.error && moved) {
    // The newest backup is not in this bucket yet.
    const { error } = await createServiceClient().from('backup_runs').update({ cloud_at: null }).not('cloud_at', 'is', null)
    if (error) log('Starting over with another bucket', error)
  }
  return outcome
}

/** For a bucket that already has backups, such as after moving to a new PC. */
export async function saveRecoveryKey(form: FormData): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  const key = readRecoveryKey(String(form.get('recovery_key') ?? ''))
  if (!key) return { error: 'The recovery key has 5 groups of 5 letters and digits. Check it against the paper.' }
  const { access } = await getCloud()
  if (!access) return NO_ACCESS
  try {
    const copies = await listCloud(access)
    let fits = !copies.length
    for (const { file } of copies) {
      if (fits) break
      fits = keyFits(await getStart(access, cloudName(file), HEADER), key)
    }
    if (!fits) return { error: 'This key opens none of the backups in the bucket. Check it against the paper.' }
  } catch (error) {
    log('Checking the recovery key', error)
    return { error: explain(error) }
  }
  return save({ cloud_backup_recovery_key: sealSecret(key) }, 'The recovery key fits.')
}

/** When the paper is lost and this PC does not have the key either. */
export async function replaceRecoveryKey(): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  const { access, recoveryKey } = await getCloud()
  if (!access) return NO_ACCESS
  if (recoveryKey) return { error: 'There is a recovery key already.' }
  return save({ cloud_backup_recovery_key: sealSecret(newRecoveryKey()) }, 'New recovery key made.')
}

/** Together with the access this opens every record of the school, so it is shown only at school. */
export async function showRecoveryKey(): Promise<ActionOutcome & { key?: string }> {
  if (!(await isAdmin())) return { error: 'Sign in again and retry.' }
  if (isExternalRequest(await headers())) return { error: 'Connect to the school network to see the recovery key.' }
  const { recoveryKey } = await getCloud()
  return recoveryKey ? { key: recoveryKey } : { error: 'There is no recovery key yet.' }
}

export async function setCloudBackup(enabled: boolean): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  if (enabled) {
    const { access, recoveryKey } = await getCloud()
    if (!access) return NO_ACCESS
    if (!recoveryKey) return { error: 'Enter the recovery key first.' }
  }
  return save({ cloud_backup_since: enabled === true ? new Date().toISOString() : null }, enabled ? 'Turned on. The newest backup goes up within a minute.' : 'Turned off. The copies in the cloud stay there.')
}

export async function retryUpload(): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  return save({}, 'It is tried again within a minute.')
}
