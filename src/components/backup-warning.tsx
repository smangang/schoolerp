import Link from 'next/link'
import { isOverdue } from '@/lib/backups'
import { getLastBackup } from '@/lib/last-backup'

/** Backups can fail without anyone noticing, so the super admin sees it on every screen. */
export async function BackupWarning() {
  if (!isOverdue((await getLastBackup())?.finished_at ?? null)) return null
  return (
    <p className="bg-signal text-signal-foreground print:hidden">
      <span className="mx-auto block max-w-5xl px-4 py-2 sm:px-6">
        The school’s records have not been backed up in the last 2 days. <Link href="/admin/settings/backups" className="font-semibold underline underline-offset-4">Open Backups</Link>
      </span>
    </p>
  )
}
