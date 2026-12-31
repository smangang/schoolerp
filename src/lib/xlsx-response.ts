import 'server-only'
import { getSession, type AppRole } from './session'
import { workbook, type Sheet } from './xlsx'

/** Why this person gets no file, or null. The pages turn people away themselves, but a file has no page around it. */
export async function refuseFile(...roles: AppRole[]): Promise<Response | null> {
  const session = await getSession()
  return session?.role && !session.mustChangePassword && roles.includes(session.role) ? null : new Response('Not allowed', { status: 403 })
}

export function xlsxResponse(name: string, sheets: Sheet[]): Response {
  const file = `${name.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()}.xlsx`
  return new Response(workbook(sheets), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      // Class names can be in any script, and the plain form holds only simple letters.
      'content-disposition': `attachment; filename="${file.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file)}`,
      'cache-control': 'private, no-store',
    },
  })
}

const STEP = 1000
/** The database hands out 1000 rows at a time. The order has to be the same for every part. */
export async function readAll<T>(part: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await part(rows.length, rows.length + STEP - 1)
    if (error || !data) throw new Error(`Reading rows for Excel failed: ${error?.message}`)
    rows.push(...data)
    if (data.length < STEP) return rows
  }
}
