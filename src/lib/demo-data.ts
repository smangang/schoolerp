import 'server-only'
import { createClient } from './supabase/server'
import type { AppRole } from './session'

export interface DemoState {
  loaded_at: string | null
  /** Students added by hand to the demo classes. */
  guests: { id: string; name: string }[]
  accounts: { id: string; name: string; role: AppRole; email: string }[]
}

/** Only for the super admin. The database refuses everyone else. */
export async function getDemoState(): Promise<DemoState> {
  const { data, error } = await (await createClient()).rpc('demo_state')
  if (error) throw new Error(`Reading the demo data failed: ${error.message}`)
  return data as DemoState
}
