import 'server-only'
import { cache } from 'react'
import { createClient } from './supabase/server'

export type AppRole = 'super_admin' | 'accountant' | 'hr' | 'teacher' | 'parent' | 'student'

/** The signed-in person, or null. A deactivated account has no role. */
export const getSession = cache(async () => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, is_active, must_change_password')
    .eq('id', data.user.id)
    .maybeSingle()
  return {
    id: data.user.id,
    email: data.user.email ?? '',
    mustChangePassword: profile?.must_change_password === true,
    name: (profile?.full_name as string | undefined) ?? data.user.email ?? '',
    role: profile?.is_active ? (profile.role as AppRole) : null,
  }
})

export async function getSchoolName(): Promise<string> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('gateway_state').maybeSingle<{ school_name: string }>()
  return data?.school_name ?? 'School ERP'
}
