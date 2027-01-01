import { reportSheets } from '@/lib/reports'
import { xlsxResponse } from '@/lib/xlsx-response'
import { readRequest } from '../files'

export async function GET(request: Request) {
  const asked = await readRequest(request)
  return asked.refused ?? xlsxResponse(asked.name, reportSheets(asked.reports, asked.days))
}
