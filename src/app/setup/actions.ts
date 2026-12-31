'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { isExternalRequest } from '@/lib/network'
import { passwordFits } from '@/lib/staff'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export interface SetupState {
  error: string | null
  values?: { school: string; name: string; email: string }
}

export async function createSuperAdmin(_: SetupState, form: FormData): Promise<SetupState> {
  const text = (key: string) => String(form.get(key) ?? '').trim()
  const values = { school: text('school'), name: text('name'), email: text('email') }
  const password = String(form.get('password') ?? '')
  const fail = (error: string) => ({ error, values })

  if (isExternalRequest(await headers())) return fail('Set up the school from a computer on the school network.')
  if (!values.school || !values.name || !values.email) return fail('Fill in every field.')
  if (!passwordFits(password)) return fail('Use 10 to 72 characters for the password.')

  const service = createServiceClient()
  const { data: needsSetup } = await service.rpc('needs_setup')
  if (!needsSetup) return fail('This school already has a super admin. Sign in instead.')

  const { data, error } = await service.auth.admin.createUser({ email: values.email, password, email_confirm: true })
  if (error) return fail(`The account could not be created: ${error.message}`)

  // The database allows this once, even if two people submit at the same moment.
  const { error: roleError } = await service.rpc('create_first_super_admin', {
    user_id: data.user.id,
    name: values.name,
  })
  if (roleError) {
    await service.auth.admin.deleteUser(data.user.id)
    return fail('This school already has a super admin. Sign in instead.')
  }

  const supabase = await createClient()
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: values.email, password })
  if (signInError) redirect('/login')
  await supabase.from('system_settings').update({ school_name: values.school }).not('id', 'is', null)
  redirect('/admin/website/details')
}
