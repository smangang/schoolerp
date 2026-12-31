import 'server-only'
import { cache } from 'react'
import { isCloudOld } from './backups'
import { createClient } from './supabase/server'

export const getLastBackup = cache(async () => {
  const { data, error } = await (await createClient()).from('backup_runs').select('finished_at')
    .not('file_name', 'is', null).order('finished_at', { ascending: false }).limit(1).maybeSingle<{ finished_at: string }>()
  if (error) console.error('Reading the last backup failed:', error.message)
  return data
})

/** Whether copies go to the cloud, when the last one was made and what went wrong since. */
export const getCloudState = cache(async () => {
  const supabase = await createClient()
  const [settings, copy] = await Promise.all([
    supabase.from('system_settings').select('since:cloud_backup_since, bucket:cloud_backup_bucket, host:cloud_backup_host, keyId:cloud_backup_key_id, error:cloud_backup_error')
      .maybeSingle<{ since: string | null; bucket: string | null; host: string | null; keyId: string | null; error: string | null }>(),
    supabase.from('backup_runs').select('cloud_at').not('cloud_at', 'is', null).order('cloud_at', { ascending: false }).limit(1).maybeSingle<{ cloud_at: string }>(),
  ])
  if (settings.error || copy.error) console.error('Reading the state of the cloud copies failed:', (settings.error ?? copy.error)?.message)
  const last = copy.data?.cloud_at ?? null
  const since = settings.data?.since ?? null
  // Just turned on, so the first copy may still be on its way.
  return { ...settings.data, since, last, overdue: Boolean(since && isCloudOld(last && last > since ? last : since)) }
})
