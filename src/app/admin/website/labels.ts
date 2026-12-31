import type { CmsType } from '@/lib/cms'

export const TYPE_LABELS: Record<CmsType, { plural: string; add: string; hint: string }> = {
  Notice: { plural: 'Notices', add: 'Add a notice', hint: 'Holidays, exam dates and circulars. The newest five move across the home page.' },
  Event: { plural: 'Events', add: 'Add an event', hint: 'Upcoming events are on the home page. They move to past events after their date.' },
  Gallery: { plural: 'Photo albums', add: 'Add an album', hint: 'The newest four albums are on the home page.' },
  Banner: { plural: 'Home page photo', add: 'Add a photo', hint: 'The newest one is shown beside the school’s name.' },
}
