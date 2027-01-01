import { SLIP } from '@/app/payroll/data'
import { getLook } from '@/app/payroll/look'
import { PayslipsPdf } from '@/app/payroll/payroll-pdf'
import { isUuid } from '@/lib/admission-form'
import type { Payslip } from '@/lib/payroll'
import { pdfResponse } from '@/lib/pdf'
import { createClient } from '@/lib/supabase/server'
import { refuseFile } from '@/lib/xlsx-response'

/** Row-level security gives staff their own approved payslips, and HR those of everyone. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = await refuseFile('super_admin', 'accountant', 'hr', 'teacher')
  if (refused) return refused
  const { id } = await params, supabase = await createClient()
  const { data: slip } = isUuid(id) ? await supabase.from('payslips').select(SLIP).eq('id', id).maybeSingle<Payslip>() : { data: null }
  if (!slip) return new Response('There is no such payslip.', { status: 404 })
  // Only HR can read the months themselves, and a draft is not a payslip yet.
  const { data: run } = await supabase.from('payroll_runs').select('status').eq('month', slip.month).maybeSingle<{ status: string }>()
  if (run && run.status !== 'Approved') return new Response('This month is not approved yet.', { status: 409 })
  return pdfResponse(<PayslipsPdf slips={[slip]} {...await getLook()} />, `Payslip ${slip.month.slice(0, 7)} ${slip.person.name}`)
}
