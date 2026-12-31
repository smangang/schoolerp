import { Readable } from 'node:stream'
import { backupTime, cloudName } from '@/lib/backups'
import { explain, getCloud } from '@/lib/cloud-backup'
import { openedSize, openFile, WrongKey } from '@/lib/cloud-file'
import { isExternalRequest } from '@/lib/network'
import { getFile, R2Refusal } from '@/lib/r2'
import { getSession } from '@/lib/session'

/** Brings a backup back from the cloud and opens it on the way, so the file is ready for restore-backup.bat. */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  const session = await getSession()
  if (session?.role !== 'super_admin' || session.mustChangePassword) return new Response('Not found', { status: 404 })
  if (isExternalRequest(request.headers)) return new Response('Backups can be downloaded on the school network only.', { status: 403 })
  if (!backupTime(file)) return new Response('Not found', { status: 404 })
  const { access, recoveryKey } = await getCloud()
  if (!access || !recoveryKey) return new Response('Enter the access and the recovery key on the Backups page first.', { status: 409 })

  let parts, first, size
  try {
    const locked = await getFile(access, cloudName(file), request.signal)
    size = Number(locked.headers.get('content-length'))
    parts = openFile(Readable.fromWeb(locked.body as Parameters<typeof Readable.fromWeb>[0]), size, file, recoveryKey)
    // Opened before answering, so a wrong key gives a message and not half a file.
    first = await parts.next()
  } catch (error) {
    console.error('Reading a backup from the cloud failed:', error instanceof Error ? error.message : error)
    if (error instanceof WrongKey) return new Response('This backup was made with another recovery key. Enter that key on the Backups page.', { status: 409 })
    if (error instanceof R2Refusal && error.status === 404) return new Response('This backup is not in the cloud any more.', { status: 404 })
    return new Response(explain(error), { status: 502 })
  }
  async function* rest() {
    if (!first!.done) yield first!.value
    yield* parts!
  }
  // Damage further on breaks the download off, and the browser reports it as failed.
  return new Response(Readable.toWeb(Readable.from(rest())) as ReadableStream, {
    headers: {
      'content-type': 'application/x-tar',
      'content-length': String(openedSize(size)),
      'content-disposition': `attachment; filename="${file}"`,
      'cache-control': 'private, no-store',
    },
  })
}
