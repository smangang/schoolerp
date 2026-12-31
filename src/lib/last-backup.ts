import 'server-only'
import { cache } from 'react'
import { createClient } from './supabase/server'

export const getLastBackup = cache(async () => {
  const { data, error } = await (await createClient()).from('backup_runs').select('finished_at')
    .not('file_name', 'is', null).order('finished_at', { ascending: false }).limit(1).maybeSingle<{ finished_at: string }>()
  if (error) console.error('Reading the last backup failed:', error.message)
  return data
})
