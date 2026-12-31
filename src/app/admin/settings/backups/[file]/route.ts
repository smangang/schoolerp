import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { BACKUP_DIR } from '@/lib/backup-files'
import { backupTime } from '@/lib/backups'
import { isExternalRequest } from '@/lib/network'
import { getSession } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'

/** One file with every record of the school, so only the super admin gets it, and only at school. */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword) return new Response('Not found', { status: 404 })
  if (isExternalRequest(request.headers)) return new Response('Backups can be downloaded on the school network only.', { status: 403 })
  if (!backupTime(file)) return new Response('Not found', { status: 404 })

  const full = path.join(BACKUP_DIR, file)
  const info = await stat(full).catch(() => null)
  if (!info?.isFile()) return new Response('Not found', { status: 404 })
  const stream = createReadStream(full)
  // Counts as copied only when the whole file was read.
  stream.once('end', async () => {
    const { error } = await createServiceClient().from('backup_runs').update({ downloaded_at: new Date().toISOString() }).eq('file_name', file)
    if (error) console.error('Recording a backup download failed:', error.message)
  })
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      'content-type': 'application/x-tar',
      'content-length': String(info.size),
      'content-disposition': `attachment; filename="${file}"`,
      'cache-control': 'private, no-store',
    },
  })
}
