import 'server-only'
import { cookies } from 'next/headers'
import { createClient } from './supabase/server'
import { DEFAULT_SCHEME, pickPalette, readPalette } from './theme'

export async function getSchoolColors() {
  const { data, error } = await (await createClient()).rpc('school_colors').maybeSingle<{ color_scheme: string; custom_colors: unknown }>()
  // Better in the usual colours than not at all.
  if (error) console.error('Reading the colours failed:', error.message)
  const scheme = data?.color_scheme ?? DEFAULT_SCHEME
  return { scheme, custom: readPalette(data?.custom_colors), palette: pickPalette(scheme, data?.custom_colors) }
}

/** What the person chose on this device, or nothing, and then the device decides. */
export async function getMode(): Promise<'light' | 'dark' | undefined> {
  const mode = (await cookies()).get('mode')?.value
  return mode === 'light' || mode === 'dark' ? mode : undefined
}
