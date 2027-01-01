import 'server-only'
import { daysOf, pickReports, type Days, type Report } from '@/lib/reports'
import { refuseFile } from '@/lib/xlsx-response'
import { getDays, getReports } from './data'

/** What a file is made of, or the answer when there is none. */
export async function readRequest(request: Request): Promise<{ refused: Response } | { refused: null; reports: Report[]; days: Days; name: string }> {
  const refused = await refuseFile('super_admin', 'accountant')
  if (refused) return { refused }
  const params = new URL(request.url).searchParams
  const { problem, ...chosen } = await getDays((key) => params.get(key))
  const keys = pickReports(params.getAll('r'))
  if (problem || !keys.length) return { refused: new Response(problem ?? 'Tick at least one report, then save the file again.', { status: 400 }) }
  const reports = await getReports(keys, chosen), { from, to } = daysOf(keys, chosen)
  return { refused: null, reports, days: { from, to }, name: `${reports.length === 1 ? reports[0].title : 'School report'} ${from === to ? from : `${from} to ${to}`}` }
}
