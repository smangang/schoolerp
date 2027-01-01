'use server'
import { revalidatePath } from 'next/cache'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { CUSTOM, readPalette, SCHEMES } from '@/lib/theme'
import type { ActionOutcome } from '@/lib/use-action'

export async function saveColors(scheme: string, colors: (string | null)[]): Promise<ActionOutcome> {
  const session = await getSession()
  const custom = scheme === CUSTOM ? readPalette(colors) : null
  if (session?.role !== 'super_admin' || session.mustChangePassword || (!custom && !Object.hasOwn(SCHEMES, scheme))) return { error: 'The colours were not saved. Sign in again and retry.' }
  const { data, error } = await (await createClient()).from('system_settings').update({ color_scheme: scheme, ...(custom && { custom_colors: custom }) }).not('id', 'is', null).select('id')
  if (error || !data.length) {
    console.error('Saving the colours failed:', error?.message ?? 'no settings')
    return { error: 'The colours were not saved. Sign in again and retry.' }
  }
  revalidatePath('/', 'layout')
  return { done: 'Saved. Everyone sees the new colours from their next page.' }
}
