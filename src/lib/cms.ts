export const CMS_TYPES = ['Notice', 'Event', 'Gallery', 'Banner'] as const
export type CmsType = (typeof CMS_TYPES)[number]

export interface CmsItem {
  id: string
  type: CmsType
  title: string
  slug: string
  body: string | null
  media_paths: string[]
  is_public: boolean
  published_at: string | null
  event_date: string | null
}

/** Public pages, by address. Banners appear only on the home page. */
export const SECTIONS = {
  notices: { type: 'Notice', title: 'Notices', empty: 'There are no notices right now.' },
  events: { type: 'Event', title: 'Events', empty: 'No events have been announced yet.' },
  gallery: { type: 'Gallery', title: 'Gallery', empty: 'Photos from school will appear here.' },
} as const satisfies Record<string, { type: CmsType; title: string; empty: string }>

export type SectionKey = keyof typeof SECTIONS
export const isSection = (value: string): value is SectionKey => Object.hasOwn(SECTIONS, value)

export const MAX_PHOTOS = 20

/** Relative, so photos load on localhost, the LAN address and any tunnel address. */
export const assetUrl = (path: string) =>
  `/supabase/storage/v1/object/public/school-assets/${path.split('/').map(encodeURIComponent).join('/')}`
