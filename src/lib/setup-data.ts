import 'server-only'
import { cache } from 'react'
import type { SetupFacts } from './setup'
import { createClient } from './supabase/server'

/** Null for anyone but the super admin. */
export const getSetup = cache(async (): Promise<SetupFacts | null> => {
  const { data, error } = await (await createClient()).rpc('setup_progress')
  if (error) throw new Error(`Reading the setup failed: ${error.message}`)
  return data
})
