import { createBrowserClient } from '@supabase/ssr'
import { AUTH_COOKIE } from './cookie'

/** Talks to Supabase through this site's own /supabase path, whatever address the page was opened on. */
export function createClient(anonKey: string) {
  return createBrowserClient(`${window.location.origin}/supabase`, anonKey, {
    cookieOptions: { name: AUTH_COOKIE, secure: window.location.protocol === 'https:' },
  })
}
