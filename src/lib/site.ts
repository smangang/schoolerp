import 'server-only'
import { cache } from 'react'
import type { CmsItem, CmsType } from './cms'
import { createClient } from './supabase/server'

export interface SiteInfo {
  school_name: string
  contact_address: string | null
  contact_phone: string | null
  contact_email: string | null
  principal_name: string | null
  principal_message: string | null
  principal_photo_path: string | null
  admissions_open: boolean
  school_logo_path: string | null
  /** The board and its numbers for this school, as printed on certificates. */
  affiliation: string | null
}

export const getSiteInfo = cache(async (): Promise<SiteInfo> => {
  const { data, error } = await (await createClient()).rpc('site_info').single<SiteInfo>()
  if (error) throw new Error(`Reading the school's details failed: ${error.message}`)
  return data
})

const COLUMNS = 'id, type, title, slug, body, media_paths, is_public, published_at, event_date'

// Says "published" itself instead of leaving it to row-level security, which also
// lets a signed-in super admin read drafts.
const published = (supabase: Awaited<ReturnType<typeof createClient>>) =>
  supabase
    .from('cms_content')
    .select(COLUMNS)
    .eq('is_public', true)
    .lte('published_at', new Date().toISOString())

export async function listPublished(type: CmsType, limit: number): Promise<CmsItem[]> {
  const query = published(await createClient()).eq('type', type)
  const { data, error } = await (type === 'Event'
    ? query.order('event_date', { ascending: false, nullsFirst: false })
    : query.order('published_at', { ascending: false })
  ).limit(limit)
  if (error) throw new Error(`Reading website content failed: ${error.message}`)
  return data as CmsItem[]
}

export const getPublished = cache(async (type: CmsType, slug: string): Promise<CmsItem | null> => {
  const { data, error } = await published(await createClient()).eq('type', type).eq('slug', slug).maybeSingle()
  if (error) throw new Error(`Reading website content failed: ${error.message}`)
  return data as CmsItem | null
})
