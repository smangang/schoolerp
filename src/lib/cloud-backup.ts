import 'server-only'
import { open } from 'node:fs/promises'
import path from 'node:path'
import { BACKUP_DIR } from './backup-files'
import { backupOf, cloudName, toRemove } from './backups'
import { lockedSize, lockFile } from './cloud-file'
import { listFiles, putFile, R2Refusal, removeFile, type R2Access } from './r2'
import { openSecret } from './secret-box'
import { createServiceClient } from './supabase/server'

export const PREFIX = 'school-backup-'
const HALF_HOUR_MS = 30 * 60_000

interface Upload { file: string; sent: number; size: number; stopped: boolean }
// Shared through the process, because Next.js loads this module separately for the background job and for pages.
const shared = globalThis as typeof globalThis & { cloudBackup?: { upload: Upload | null; waitUntil: number } }
const state = (shared.cloudBackup ??= { upload: null, waitUntil: 0 })

/** The copy on its way now, if any. */
export const currentUpload = () => state.upload && { file: state.upload.file, percent: Math.floor((100 * state.upload.sent) / state.upload.size) }

/** After a change of the settings: gives up what is on its way and tries again within a minute. */
export function restartUpload() {
  state.waitUntil = 0
  if (state.upload) state.upload.stopped = true
}

/** The access and the recovery key, each null when not saved or when this PC cannot open it. Never send these to a browser. */
export async function getCloud(): Promise<{ since: string | null; access: R2Access | null; recoveryKey: string | null }> {
  const { data, error } = await createServiceClient().from('system_settings')
    .select('cloud_backup_since, cloud_backup_host, cloud_backup_bucket, cloud_backup_key_id, cloud_backup_secret, cloud_backup_recovery_key').maybeSingle<Record<string, string | null>>()
  if (error) throw new Error(`Reading the cloud settings failed: ${error.message}`)
  const secret = data?.cloud_backup_secret && openSecret(data.cloud_backup_secret)
  return {
    since: data?.cloud_backup_since ?? null,
    access: secret ? { host: data.cloud_backup_host!, bucket: data.cloud_backup_bucket!, keyId: data.cloud_backup_key_id!, secret } : null,
    recoveryKey: (data?.cloud_backup_recovery_key && openSecret(data.cloud_backup_recovery_key)) || null,
  }
}

/** A sentence for the super admin about why Cloudflare did not do it. */
export function explain(error: unknown): string {
  if (!(error instanceof R2Refusal)) return 'Cloudflare could not be reached. Check the internet connection of the server PC.'
  if (error.status === 404) return 'Cloudflare has no bucket with this name in this account.'
  return 'Cloudflare refused the access key. It must be allowed to read and write objects in this bucket.'
}

/** Newest first, with the size in the cloud. */
export async function listCloud(access: R2Access) {
  const files = await listFiles(access, PREFIX)
  return files.flatMap(({ key, size }) => {
    const file = backupOf(key)
    return file ? [{ file, size }] : []
  }).sort((a, b) => b.file.localeCompare(a.file))
}

/** Uploads the newest backup unless that is done, then removes copies that are no longer needed. */
export async function saveCloudCopy(): Promise<void> {
  if (Date.now() < state.waitUntil) return
  const { since, access, recoveryKey } = await getCloud()
  if (!since) return
  const service = createServiceClient()
  const note = async (problem: string | null) => {
    const { error } = await service.from('system_settings').update({ cloud_backup_error: problem }).not('id', 'is', null)
    if (error) console.error('Recording the state of the cloud copy failed:', error.message)
  }
  const { data: run, error } = await service.from('backup_runs').select('id, file_name, cloud_at').not('file_name', 'is', null)
    .order('finished_at', { ascending: false }).limit(1).maybeSingle<{ id: string; file_name: string; cloud_at: string | null }>()
  if (error) throw new Error(error.message)
  if (!run || run.cloud_at) return
  if (!access || !recoveryKey) {
    state.waitUntil = Date.now() + HALF_HOUR_MS
    return note('The access and the recovery key were saved on another PC. Enter them again.')
  }

  let upload: Upload | null = null
  try {
    const size = await uploadOnce(access, recoveryKey, run.file_name, (started) => { upload = state.upload = started })
    if (!(await listCloud(access)).some((copy) => copy.file === run.file_name && copy.size === size)) throw new Error('The copy is not in the bucket after the upload')
    // Another bucket may have been saved meanwhile, and this copy is not in that one.
    if ((upload as Upload | null)?.stopped) return
    const saved = await service.from('backup_runs').update({ cloud_at: new Date().toISOString() }).eq('id', run.id)
    if (saved.error) throw new Error(saved.error.message)
    await note(null)
  } catch (problem) {
    if ((upload as Upload | null)?.stopped) return
    console.error('Saving the backup in the cloud failed:', problem instanceof Error ? problem.message : problem)
    state.waitUntil = Date.now() + HALF_HOUR_MS
    const gone = problem instanceof Error && 'code' in problem && problem.code === 'ENOENT'
    return note(gone ? 'The newest backup is not in the backups folder any more. Make a new one.' : explain(problem))
  } finally {
    state.upload = null
  }

  try {
    for (const file of toRemove((await listCloud(access)).map((copy) => copy.file))) await removeFile(access, cloudName(file))
  } catch (problem) {
    // The new copy is safe. The old ones go next time.
    console.error('Removing old cloud copies failed:', problem instanceof Error ? problem.message : problem)
  }
}

/** Returns the size the copy has in the cloud. */
async function uploadOnce(access: R2Access, recoveryKey: string, file: string, onStart: (upload: Upload) => void): Promise<number> {
  const handle = await open(path.join(BACKUP_DIR, file))
  try {
    const { size } = await handle.stat()
    const locked = lockedSize(size)
    // Already there when the portal stopped just after an upload.
    if ((await listCloud(access)).some((copy) => copy.file === file && copy.size === locked)) return locked
    const upload: Upload = { file, sent: 0, size: locked, stopped: false }
    onStart(upload)
    const read = async (offset: number, length: number) => {
      const bytes = Buffer.alloc(length)
      for (let done = 0; done < length;) {
        const { bytesRead } = await handle.read(bytes, done, length - done, offset + done)
        if (!bytesRead) throw new Error('The backup file is shorter than expected')
        done += bytesRead
      }
      return bytes
    }
    await putFile(access, cloudName(file), lockFile(read, size, file, recoveryKey), (bytes) => {
      upload.sent += bytes
      if (upload.stopped) throw new Error('The settings were changed')
    })
    return locked
  } finally {
    await handle.close()
  }
}
