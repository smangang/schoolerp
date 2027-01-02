import { redirect } from 'next/navigation'

/** The period times became part of the school timings. Old bookmarks still arrive here. */
export default function PeriodsPage() {
  redirect('/admin/settings/timings')
}
