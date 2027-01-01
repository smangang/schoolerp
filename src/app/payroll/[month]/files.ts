import 'server-only'
import { refuseFile } from '@/lib/xlsx-response'
import { getRun } from '../data'

type Params = Promise<{ month: string }>

/** The month that a file is asked for, or the answer when there is none. */
export async function readMonth(params: Params, approved = false) {
  const refused = await refuseFile('super_admin', 'hr')
  if (refused) return { refused }
  const { month } = await params, found = await getRun(month)
  if (!found || !found.slips.length) return { refused: new Response('There is nobody on this payroll.', { status: 404 }) }
  if (approved && found.run.status !== 'Approved') return { refused: new Response('This month is not approved yet.', { status: 409 }) }
  return { refused: null, month, ...found }
}
