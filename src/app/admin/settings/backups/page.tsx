import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { listBackupFiles } from '@/lib/backup-files'
import { formatSize, isCopyOld, isOverdue } from '@/lib/backups'
import { formatDateTime } from '@/lib/dates'
import { getLastBackup } from '@/lib/last-backup'
import { isExternalRequest } from '@/lib/network'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { BackupButton } from './backup-button'

export const metadata: Metadata = { title: 'Backups' }

interface Run {
  created_at: string
  started_at: string | null
  finished_at: string | null
  error: string | null
}

export default async function BackupsPage() {
  const supabase = await createClient()
  const [files, last, latest, copied, away] = await Promise.all([
    listBackupFiles(),
    getLastBackup(),
    supabase.from('backup_runs').select('created_at, started_at, finished_at, error').order('created_at', { ascending: false }).limit(1).maybeSingle<Run>(),
    supabase.from('backup_runs').select('downloaded_at').not('downloaded_at', 'is', null).order('downloaded_at', { ascending: false }).limit(1).maybeSingle<{ downloaded_at: string }>(),
    headers().then(isExternalRequest),
  ])
  if (latest.error || copied.error) throw new Error(`Reading backups failed: ${(latest.error ?? copied.error)?.message}`)
  const run = latest.data
  const lastCopy = copied.data?.downloaded_at ?? null
  const overdue = isOverdue(last?.finished_at ?? null)

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="mb-6 text-3xl font-bold">Backups</h1>
      <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_20rem]">
        <div className="space-y-8">
          <section aria-label="Last backup" className={cn('space-y-4 border-l-4 bg-card px-5 py-4', overdue ? 'border-closed' : 'border-open')}>
            <div>
              <p className={cn('text-xl font-bold', overdue && 'text-destructive')}>{last ? `Last backup ${formatDateTime(last.finished_at)}` : 'No backup yet'}</p>
              <p className="text-muted-foreground">One is made every day at 3 pm, or as soon as the server PC is on again.</p>
            </div>
            {run?.error && <p className="text-destructive">The latest try, {formatDateTime(run.finished_at!)}, failed. {run.error} It is tried again every half hour.</p>}
            <BackupButton running={Boolean(run && !run.finished_at)} waitingSince={run && !run.started_at && !run.finished_at ? run.created_at : null} />
          </section>

          <section aria-labelledby="files">
            <h2 id="files" className="mb-1 text-xl font-bold">Saved backups</h2>
            <p className="mb-3 text-muted-foreground">The last 7 days, 5 weeks and 12 months are kept. Older ones are removed.</p>
            {files === null ? <p className="text-destructive">The backups folder on the server PC cannot be read. Run start-school-server.bat on that PC.</p>
              : files.length ? (
                <ul className="divide-y rounded-lg border bg-card">
                  {files.map(({ name, madeAt, size }) => (
                    <li key={name} className="flex flex-wrap items-center justify-between gap-x-6 px-4 py-3">
                      <span><span className="font-semibold">{formatDateTime(madeAt)}</span> <span className="text-muted-foreground">{formatSize(size)}</span></span>
                      {!away && <a href={`/admin/settings/backups/${name}`} download aria-label={`Download the backup of ${formatDateTime(madeAt)}`} className="font-semibold text-primary underline underline-offset-4">Download</a>}
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Backups appear here when the first one is ready.</p>}
          </section>
        </div>

        <aside className="space-y-8">
          <section aria-labelledby="copy">
            <h2 id="copy" className="mb-2 text-xl font-bold">Keep a copy elsewhere</h2>
            <p className={cn('mb-3 font-semibold', isCopyOld(lastCopy) ? 'text-wait' : 'text-open')}>{lastCopy ? `Last downloaded ${formatDateTime(lastCopy)}` : 'Never downloaded'}</p>
            <p>These backups are on the server PC. If its disk fails or it is stolen, they are lost with it. Once a week, download the newest one to a pen drive that is kept in another place.</p>
            <p className="mt-3">The file holds every student’s details and has no password. Keep it as safe as the paper records.</p>
            {away && <p className="mt-3 font-semibold">Connect to the school network to download.</p>}
          </section>
          <section aria-labelledby="restore">
            <h2 id="restore" className="mb-2 text-xl font-bold">Put a backup back</h2>
            <p>On the server PC, open the portal’s folder and double-click restore-backup.bat. On a new PC, first run start-school-server.bat and copy the file into the backups folder.</p>
          </section>
        </aside>
      </div>
    </main>
  )
}
