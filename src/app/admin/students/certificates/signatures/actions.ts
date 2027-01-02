'use server'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { signKey, signTitle } from '@/lib/certificate-signatures'
import { CERTIFICATE_LABEL, CERTIFICATE_TYPES, type CertificateType } from '@/lib/certificates'
import { detectFileType } from '@/lib/file-type'
import { getSession, type AppRole } from '@/lib/session'
import { chosenFiles, removeFiles, storeFiles } from '@/lib/store-files'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const MAX_BYTES = 2 * 1024 * 1024

async function clientOf(...roles: AppRole[]) {
  const session = await getSession()
  return session?.role && roles.includes(session.role) && !session.mustChangePassword ? createClient() : null
}
const refresh = () => { revalidatePath('/admin/students/certificates', 'layout'); revalidatePath('/admin/settings/certificates', 'layout') }

/** `form` holds the name, and a picture when a new one was chosen. */
export async function saveSignature(title: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientOf('super_admin'), key = typeof title === 'string' ? signKey(title) : ''
  if (!supabase || !key || key !== title || key.length > 40) return REFUSED
  const name = String(form.get('name') ?? '').trim().replace(/\s+/g, ' ').slice(0, 120), [file] = chosenFiles(form)
  if (!name && !/seal$/.test(key)) return { error: 'Enter whose signature it is.' }
  const { data: before, error: unread } = await supabase.from('signatures').select('path').eq('title', key).maybeSingle<{ path: string }>()
  if (unread) return REFUSED
  if (!file && !before) return { error: 'Choose a picture of the signature.' }
  let path = before?.path
  if (file) {
    if (file.size > MAX_BYTES || detectFileType(new Uint8Array(await file.arrayBuffer()))?.ext !== 'png') return { error: 'This picture cannot be used. Choose another one.' }
    const stored = await storeFiles(supabase, 'signatures', randomUUID(), [file])
    if ('error' in stored) return stored
    path = stored.paths[0]
  }
  const { error } = await supabase.from('signatures').upsert({ title: key, name: name || null, path, updated_at: new Date().toISOString() })
  if (error) {
    console.error('Saving a signature failed:', error.message)
    if (file) await removeFiles(supabase, 'signatures', [path!])
    return REFUSED
  }
  // The database keeps a picture that a certificate already given is printed with.
  if (file && before) await removeFiles(supabase, 'signatures', [before.path])
  refresh()
  return { done: `Saved for ${signTitle(key).toLowerCase()}. New certificates use it where signatures are on.` }
}

export async function removeSignature(title: string): Promise<ActionOutcome> {
  const supabase = await clientOf('super_admin')
  if (!supabase || typeof title !== 'string') return REFUSED
  const { data, error } = await supabase.from('signatures').delete().eq('title', title).select('path').maybeSingle<{ path: string }>()
  if (error) {
    console.error('Removing a signature failed:', error.message)
    return REFUSED
  }
  if (data) await removeFiles(supabase, 'signatures', [data.path])
  refresh()
  return { done: 'Removed. Certificates already given keep it.' }
}

/** The office decides for each kind whether new certificates are printed with the signatures. */
export async function switchSignatures(type: CertificateType, on: boolean): Promise<ActionOutcome> {
  const supabase = await clientOf('super_admin', 'accountant')
  if (!supabase || !CERTIFICATE_TYPES.includes(type)) return REFUSED
  const { error } = on ? await supabase.from('signed_kinds').upsert({ type }, { ignoreDuplicates: true }) : await supabase.from('signed_kinds').delete().eq('type', type)
  if (error) {
    console.error('Switching signatures failed:', error.message)
    return REFUSED
  }
  refresh()
  return { done: `${CERTIFICATE_LABEL[type]}: signatures are ${on ? 'on' : 'off'} for new ones.` }
}
