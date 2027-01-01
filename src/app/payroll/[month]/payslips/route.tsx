import { pdfResponse } from '@/lib/pdf'
import { getLook } from '../../look'
import { PayslipsPdf } from '../../payroll-pdf'
import { readMonth } from '../files'

export async function GET(_: Request, { params }: { params: Promise<{ month: string }> }) {
  const asked = await readMonth(params, true)
  return asked.refused ?? pdfResponse(<PayslipsPdf slips={asked.slips} {...await getLook()} />, `Payslips ${asked.month}`)
}
