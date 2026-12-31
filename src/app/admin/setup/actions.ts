'use server'
import { revalidatePath } from 'next/cache'
import { getSession } from '@/lib/session'
import { setupSteps, setupSummary } from '@/lib/setup'
import { getSetup } from '@/lib/setup-data'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function save(values: { setup_skipped?: string[]; setup_finished_at?: string }): Promise<ActionOutcome> {
  const { data, error } = await (await createClient()).from('system_settings').update(values).not('id', 'is', null).select('id')
  if (error || !data.length) {
    console.error('Saving the setup failed:', error?.message ?? 'no settings')
    return REFUSED
  }
  // The checklist floats over every screen.
  revalidatePath('/', 'layout')
  return { done: 'Saved' }
}

async function currentSetup() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword ? getSetup() : null
}

export async function skipStep(key: string, skip: boolean): Promise<ActionOutcome> {
  const facts = await currentSetup()
  if (!facts || !setupSteps(facts).some((step) => step.key === key && step.skippable)) return REFUSED
  return save({ setup_skipped: skip ? [...new Set([...facts.skipped, key])] : facts.skipped.filter((one) => one !== key) })
}

export async function finishSetup(): Promise<ActionOutcome> {
  const facts = await currentSetup()
  if (!facts) return REFUSED
  const { next } = setupSummary(setupSteps(facts))
  if (next) return { error: `${next.title} is not done yet.` }
  return save({ setup_finished_at: new Date().toISOString() })
}
