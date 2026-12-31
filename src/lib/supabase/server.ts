import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { AUTH_COOKIE } from './cookie'

export const supabaseUrl = () => process.env.INTERNAL_SUPABASE_URL!
export const anonKey = () => process.env.SUPABASE_ANON_KEY!

/** Acts as the signed-in user, so row-level security applies. */
export async function createClient() {
  const store = await cookies()
  return createServerClient(supabaseUrl(), anonKey(), {
    cookieOptions: { name: AUTH_COOKIE },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          for (const { name, value, options } of all) store.set(name, value, options)
        } catch {
          // Pages cannot set cookies. Middleware has already refreshed the session.
        }
      },
    },
  })
}

/** Bypasses row-level security. Only for first-run setup, the public admission form, sign-in accounts and online payments. */
export function createServiceClient() {
  return createSupabaseClient(supabaseUrl(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Checks a password without touching anyone's session on this device. */
export async function isPassword(email: string, password: string): Promise<boolean> {
  const client = createSupabaseClient(supabaseUrl(), anonKey(), { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (!error) await client.auth.signOut({ scope: 'local' })
  return !error
}
