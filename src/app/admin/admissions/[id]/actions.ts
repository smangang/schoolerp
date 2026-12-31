'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid, STATUSES, type AdmissionDocument } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'

const NOT_SAVED = 'The change was not saved. Sign in again and retry.'

// Row-level security decides who may do either of these: a refused change matches no rows.
export async function saveProgress(id: string, status: string, note: string): Promise<{ error?: string }> {
  if (!isUuid(id) || !(STATUSES as readonly string[]).includes(status)) return { error: NOT_SAVED }
  if (note.length > 2000) return { error: 'Shorten the note to 2,000 characters.' }
  const { data, error } = await (await createClient())
    .from('admissions').update({ status, office_note: note.trim() || null }).eq('id', id).select('id')
  if (error || !data.length) return { error: NOT_SAVED }
  revalidatePath(`/admin/admissions/${id}`)
  return {}
}

export async function deleteAdmission(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: NOT_SAVED }
  const supabase = await createClient()
  const { data, error } = await supabase.from('admissions').delete().eq('id', id).select('documents_json')
  if (error || !data.length) return { error: 'It was not deleted. Sign in again and retry.' }
  const paths = (data[0].documents_json as AdmissionDocument[]).map(({ path }) => path)
  if (paths.length) {
    const { error: fileError } = await supabase.storage.from('admissions').remove(paths)
    if (fileError) console.error('Removing admission documents failed:', fileError.message)
  }
  redirect('/admin/admissions')
}
