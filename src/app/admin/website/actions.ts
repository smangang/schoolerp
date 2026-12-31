'use server'
import { randomUUID } from 'node:crypto'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { CMS_TYPES, MAX_PHOTOS, type CmsItem, type CmsType } from '@/lib/cms'
import { isDate } from '@/lib/dates'
import { detectFileType } from '@/lib/file-type'
import { getSession } from '@/lib/session'
import { slugify } from '@/lib/slug'
import { createClient } from '@/lib/supabase/server'

export interface SaveResult {
  error?: string
  saved?: boolean
}

type Client = Awaited<ReturnType<typeof createClient>>
const NOT_SAVED = { error: 'The change was not saved. Sign in again and retry.' }

const text = (form: FormData, key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value.trim() : ''
}
const isAdmin = async () => (await getSession())?.role === 'super_admin'

async function removePhotos(supabase: Client, paths: string[]) {
  if (!paths.length) return
  const { error } = await supabase.storage.from('school-assets').remove(paths)
  // The page no longer shows them, so the save itself still counts.
  if (error) console.error('Removing old photos failed:', error.message)
}

/** Saves every photo or none. */
async function uploadPhotos(supabase: Client, files: File[], folder: string): Promise<{ paths: string[] } | { error: string }> {
  const paths: string[] = []
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const type = detectFileType(bytes)
    const path = `${folder}/${randomUUID()}.${type?.ext}`
    const failure = !type || type.ext === 'pdf'
      ? `${file.name} is not a JPG, PNG or WebP photo.`
      : (await supabase.storage.from('school-assets').upload(path, bytes, { contentType: type.mime })).error && 'The photos could not be saved. Try again.'
    if (failure) {
      await removePhotos(supabase, paths)
      return { error: failure }
    }
    paths.push(path)
  }
  return { paths }
}

const photosIn = (form: FormData, key = 'photos') => form.getAll(key).filter((file): file is File => file instanceof File && file.size > 0)

export async function saveContent(form: FormData): Promise<SaveResult> {
  if (!(await isAdmin())) return NOT_SAVED
  const id = text(form, 'id')
  const type = text(form, 'type') as CmsType
  const title = text(form, 'title')
  const body = text(form, 'body')
  const eventDate = text(form, 'event_date')
  const publish = form.get('is_public') === 'on'
  if (!CMS_TYPES.includes(type) || (id && !isUuid(id))) return NOT_SAVED
  if (!title || title.length > 200) return { error: 'Enter a title, up to 200 characters.' }
  if (body.length > 20_000) return { error: 'The text is too long. Keep it under 20,000 characters.' }
  if (type === 'Event' && !isDate(eventDate)) return { error: 'Choose the date of the event.' }

  const supabase = await createClient()
  let existing: Pick<CmsItem, 'media_paths' | 'published_at' | 'is_public'> | null = null
  if (id) {
    const { data } = await supabase.from('cms_content').select('media_paths, published_at, is_public').eq('id', id).eq('type', type).maybeSingle()
    if (!data) return { error: 'This item was deleted. Go back to the list.' }
    existing = data
  }

  const keep = form.getAll('keep')
  const kept = (existing?.media_paths ?? []).filter((path) => keep.includes(path))
  const files = photosIn(form)
  if (kept.length + files.length > MAX_PHOTOS) return { error: `Use up to ${MAX_PHOTOS} photos.` }
  if ((type === 'Gallery' || type === 'Banner') && publish && !kept.length && !files.length) return { error: 'Add at least one photo before publishing.' }

  const uploaded = await uploadPhotos(supabase, files, 'cms')
  if ('error' in uploaded) return uploaded

  const row = {
    title,
    body: body || null,
    event_date: type === 'Event' ? eventDate : null,
    media_paths: [...kept, ...uploaded.paths],
    is_public: publish,
    // The date people first saw it. Correcting a typo later does not move it to the top.
    published_at: publish ? (existing?.is_public && existing.published_at) || new Date().toISOString() : existing?.published_at ?? null,
  }
  const result = existing
    ? await supabase.from('cms_content').update(row).eq('id', id).select('id')
    : await supabase.from('cms_content').insert({ ...row, type, slug: [slugify(title), randomUUID().slice(0, 6)].filter(Boolean).join('-') }).select('id')
  if (result.error || !result.data.length) {
    if (result.error) console.error('Saving website content failed:', result.error.message)
    await removePhotos(supabase, uploaded.paths)
    return NOT_SAVED
  }
  await removePhotos(supabase, (existing?.media_paths ?? []).filter((path) => !kept.includes(path)))
  redirect('/admin/website')
}

export async function deleteContent(id: string): Promise<SaveResult> {
  if (!isUuid(id) || !(await isAdmin())) return NOT_SAVED
  const supabase = await createClient()
  const { data, error } = await supabase.from('cms_content').delete().eq('id', id).select('media_paths')
  if (error || !data.length) return { error: 'It was not deleted. Sign in again and retry.' }
  await removePhotos(supabase, data[0].media_paths)
  redirect('/admin/website')
}

export async function saveDetails(form: FormData): Promise<SaveResult> {
  if (!(await isAdmin())) return NOT_SAVED
  const row: Record<string, string | boolean | null> = { admissions_open: form.get('admissions_open') === 'on' }
  const LIMITS = { school_name: 200, contact_address: 500, contact_phone: 60, contact_email: 254, principal_name: 200, principal_message: 5000, affiliation: 200 }
  for (const [key, limit] of Object.entries(LIMITS)) {
    const value = text(form, key)
    if (value.length > limit) return { error: `Shorten the ${key.replace('_', ' ')} to ${limit} characters.` }
    row[key] = value || null
  }
  if (!row.school_name) return { error: 'Enter the school’s name.' }

  const supabase = await createClient()
  const { data: before } = await supabase.from('system_settings').select('principal_photo_path, school_logo_path').maybeSingle()
  if (!before) return NOT_SAVED
  const added: string[] = []
  const replaced: string[] = []
  for (const [column, key, folder] of [['principal_photo_path', 'photos', 'principal'], ['school_logo_path', 'logo', 'logo']] as const) {
    const uploaded = await uploadPhotos(supabase, photosIn(form, key).slice(0, 1), folder)
    if ('error' in uploaded) {
      await removePhotos(supabase, added)
      return uploaded
    }
    added.push(...uploaded.paths)
    const old: string | null = before[column]
    if (uploaded.paths.length || !form.getAll('keep').includes(old ?? '')) {
      row[column] = uploaded.paths[0] ?? null
      if (old) replaced.push(old)
    }
  }

  const { data, error } = await supabase.from('system_settings').update(row).not('id', 'is', null).select('id')
  if (error || !data.length) {
    if (error) console.error('Saving website details failed:', error.message)
    await removePhotos(supabase, added)
    return NOT_SAVED
  }
  await removePhotos(supabase, replaced)
  redirect('/admin/website')
}
