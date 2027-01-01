'use server'
import { revalidatePath } from 'next/cache'
import { checkDesign, readDesign } from '@/lib/certificate-design'
import { CERTIFICATE_TYPES, type CertificateType } from '@/lib/certificates'
import { detectFileType } from '@/lib/file-type'
import { getSession } from '@/lib/session'
import { chosenFiles, removeFiles, storeFiles } from '@/lib/store-files'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The design was not saved. Sign in again and retry.' }
type Client = Awaited<ReturnType<typeof createClient>>

async function adminClient(type: CertificateType): Promise<Client | null> {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword && CERTIFICATE_TYPES.includes(type) ? createClient() : null
}

async function savedBackground(supabase: Client, type: CertificateType) {
  const { data } = await supabase.from('certificate_designs').select('design').eq('type', type).maybeSingle<{ design: unknown }>()
  return data && readDesign(type, data.design).background
}

/** Takes away a picture that is no longer chosen, unless a certificate already given is printed on it. */
async function dropBackground(supabase: Client, path: string | null) {
  if (!path) return
  const [given, designs] = await Promise.all([
    supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('design->>background', path),
    supabase.from('certificate_designs').select('type', { count: 'exact', head: true }).eq('design->>background', path),
  ])
  if (given.count === 0 && designs.count === 0) await removeFiles(supabase, 'school-assets', [path])
}

/** `form` holds the background picture when a new one was chosen. */
export async function saveDesign(type: CertificateType, sent: unknown, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient(type)
  if (!supabase) return REFUSED
  const checked = checkDesign(type, sent)
  if ('error' in checked) return checked
  const { design } = checked, before = await savedBackground(supabase, type), [file] = chosenFiles(form)
  // Only a picture saved with this design before, or the one sent now.
  if (!file && design.background !== null && design.background !== before) return REFUSED
  if (file) {
    const kind = detectFileType(new Uint8Array(await file.arrayBuffer()))?.ext
    if (kind !== 'jpg' && kind !== 'png') return { error: 'Choose a JPG or PNG picture for the background.' }
    const stored = await storeFiles(supabase, 'school-assets', 'certificates', [file])
    if ('error' in stored) return stored
    design.background = stored.paths[0]
  }
  const { error } = await supabase.from('certificate_designs').upsert({ type, design, updated_at: new Date().toISOString() })
  if (error) {
    console.error('Saving a certificate design failed:', error.message)
    if (file) await removeFiles(supabase, 'school-assets', [design.background!])
    return REFUSED
  }
  if (before !== design.background) await dropBackground(supabase, before)
  revalidatePath('/admin/settings/certificates', 'layout')
  return { done: 'Saved. New certificates of this kind use this design.' }
}

export async function resetDesign(type: CertificateType): Promise<ActionOutcome> {
  const supabase = await adminClient(type)
  if (!supabase) return REFUSED
  const before = await savedBackground(supabase, type)
  const { error } = await supabase.from('certificate_designs').delete().eq('type', type)
  if (error) {
    console.error('Resetting a certificate design failed:', error.message)
    return REFUSED
  }
  await dropBackground(supabase, before)
  revalidatePath('/admin/settings/certificates', 'layout')
  return { done: 'The supplied design is back.' }
}
