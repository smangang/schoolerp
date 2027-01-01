import { register } from '@/lib/payroll'
import { xlsxResponse } from '@/lib/xlsx-response'
import { readMonth } from '../files'

export async function GET(_: Request, { params }: { params: Promise<{ month: string }> }) {
  const asked = await readMonth(params)
  return asked.refused ?? xlsxResponse(`Salaries ${asked.month}`, [register(asked.slips, true)])
}
