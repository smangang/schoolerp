import Link from 'next/link'
import { isOverdue } from '@/lib/backups'
import { getCloudState, getLastBackup } from '@/lib/last-backup'

/** Backups can fail without anyone noticing, so the super admin sees it on every screen. */
export async function BackupWarning() {
  const [last, cloud] = await Promise.all([getLastBackup(), getCloudState()])
  const problem = isOverdue(last?.finished_at ?? null) ? 'The school’s records have not been backed up in the last 2 days.'
    : cloud.overdue ? 'No backup has reached the cloud in the last 3 days.' : null
  if (!problem) return null
  return (
    <p className="bg-signal text-signal-foreground print:hidden">
      <span className="mx-auto block max-w-5xl px-4 py-2 sm:px-6">
        {problem} <Link href="/admin/settings/backups" className="font-semibold underline underline-offset-4">Open Backups</Link>
      </span>
    </p>
  )
}
