import { standing } from '@/lib/payroll'
import { pdfResponse } from '@/lib/pdf'
import { getLook } from '../../look'
import { RegisterPdf } from '../../payroll-pdf'
import { readMonth } from '../files'

export async function GET(_: Request, { params }: { params: Promise<{ month: string }> }) {
  const asked = await readMonth(params)
  if (asked.refused) return asked.refused
  const { slips, run, month } = asked
  const state = standing({ status: run.status, people: slips.length, unpaid: slips.filter(({ payment_id, net }) => !payment_id && net > 0).length })
  return pdfResponse(<RegisterPdf slips={slips} month={month} standing={state} {...await getLook()} />, `Salaries ${month}`)
}
