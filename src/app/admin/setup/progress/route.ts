import { getSetup } from '@/lib/setup-data'

/** For the floating checklist, which stays on the screen while the pages change under it. */
export async function GET() {
  return Response.json(await getSetup(), { headers: { 'cache-control': 'private, no-store' } })
}
