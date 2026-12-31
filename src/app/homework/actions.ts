'use server'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { detectFileType } from '@/lib/file-type'
import { checkFiles, checkHomework } from '@/lib/homework'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
type Client = Awaited<ReturnType<typeof createClient>>

async function clientFor(...roles: string[]) {
  const session = await getSession()
  return session && !session.mustChangePassword && roles.includes(session.role ?? '') ? createClient() : null
}

const chosenFiles = (form: FormData) => form.getAll('files').filter((file): file is File => file instanceof File && file.size > 0)

async function removeFiles(supabase: Client, paths: string[]) {
  if (!paths.length) return
  const { error } = await supabase.storage.from('homework').remove(paths)
  if (error) console.error('Removing homework files failed:', error.message)
}

/** Stores all of the files or none. */
async function storeFiles(supabase: Client, id: string, files: File[]): Promise<{ paths: string[] } | { error: string }> {
  const ready: { path: string; bytes: Uint8Array; mime: string }[] = []
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const type = detectFileType(bytes)
    if (!type) return { error: `${file.name} is not a photo or a PDF. Save it as a PDF first.` }
    ready.push({ path: `${id}/${randomUUID()}.${type.ext}`, bytes, mime: type.mime })
  }
  const stored: string[] = []
  for (const { path, bytes, mime } of ready) {
    const { error } = await supabase.storage.from('homework').upload(path, bytes, { contentType: mime })
    if (error) {
      console.error('Saving a homework file failed:', error.message)
      await removeFiles(supabase, stored)
      return { error: 'The files could not be saved. Try again in a moment.' }
    }
    stored.push(path)
  }
  return { paths: stored }
}

/** `id` is made once by the browser, so a second send does not set the homework twice. */
export async function setHomework(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher')
  if (!supabase || !isUuid(id)) return REFUSED
  const [subject, section] = String(form.get('target') ?? '').split(' ')
  if (!isUuid(subject) || !(section === 'all' || isUuid(section ?? ''))) return { error: 'Choose the class and subject.' }
  const checked = checkHomework(form)
  if ('error' in checked) return checked
  const files = chosenFiles(form)
  const problem = checkFiles(files)
  if (problem) return { error: problem }
  const { data: row } = await supabase.from('subjects').select('class_id').eq('id', subject).maybeSingle()
  if (!row) return { error: 'This subject no longer exists. Reload the page.' }
  const { error } = await supabase.from('homework').insert({ id, class_id: row.class_id, section_id: section === 'all' ? null : section, subject_id: subject, ...checked.value })
  if (error?.code === '42501') return { error: 'You no longer teach this subject there. Reload the page.' }
  if (error && error.code !== '23505') {
    console.error('Setting homework failed:', error.message)
    return REFUSED
  }
  // Already there from an earlier send of the same form.
  if (!error && files.length) {
    const stored = await storeFiles(supabase, id, files)
    const saved = 'paths' in stored && await supabase.from('homework').update({ attachment_paths: stored.paths }).eq('id', id).select('id')
    if (!saved || !saved.data?.length) {
      if ('paths' in stored) await removeFiles(supabase, stored.paths)
      await supabase.from('homework').delete().eq('id', id)
      return 'error' in stored ? stored : REFUSED
    }
  }
  revalidatePath('/homework', 'layout')
  redirect('/homework')
}

export async function changeHomework(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('teacher')
  if (!supabase || !isUuid(id)) return REFUSED
  const { data: before } = await supabase.from('homework').select('due_date, attachment_paths').eq('id', id).maybeSingle<{ due_date: string | null; attachment_paths: string[] }>()
  if (!before) return { error: 'This homework has been deleted.' }
  const checked = checkHomework(form, before.due_date)
  if ('error' in checked) return checked
  const keep = form.getAll('keep')
  const kept = before.attachment_paths.filter((path) => keep.includes(path.split('/').pop()!))
  const files = chosenFiles(form)
  const problem = checkFiles(files, kept.length)
  if (problem) return { error: problem }
  const stored = await storeFiles(supabase, id, files)
  if ('error' in stored) return stored
  const { data, error } = await supabase.from('homework').update({ ...checked.value, attachment_paths: [...kept, ...stored.paths] }).eq('id', id).select('id')
  if (error || !data.length) {
    if (error) console.error('Changing homework failed:', error.message)
    await removeFiles(supabase, stored.paths)
    return REFUSED
  }
  await removeFiles(supabase, before.attachment_paths.filter((path) => !kept.includes(path)))
  revalidatePath('/homework', 'layout')
  redirect('/homework')
}

export async function deleteHomework(id: string): Promise<ActionOutcome> {
  const session = await getSession()
  const supabase = await clientFor('teacher', 'super_admin')
  if (!session || !supabase || !isUuid(id)) return REFUSED
  let query = supabase.from('homework').select('attachment_paths').eq('id', id)
  // Teachers can also read what colleagues set, but only remove their own.
  if (session.role === 'teacher') query = query.eq('teacher_id', session.id)
  const { data: before } = await query.maybeSingle<{ attachment_paths: string[] }>()
  if (!before) return REFUSED
  // The files first: once the homework is gone, nobody is allowed to remove them.
  await removeFiles(supabase, before.attachment_paths)
  const { data, error } = await supabase.from('homework').delete().eq('id', id).select('id')
  if (error || !data.length) {
    if (error) console.error('Deleting homework failed:', error.message)
    return REFUSED
  }
  revalidatePath('/homework', 'layout')
  redirect('/homework')
}
