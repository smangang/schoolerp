'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkPayment, checkSettings, checkSlip, isMonth } from '@/lib/payroll'
import { hrClient, payrollProblem } from '@/lib/payroll-client'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

/** Calls a payroll function for a month given as YYYY-MM. */
async function change(name: string, month: string, more: Record<string, unknown>, done: string, role?: 'super_admin'): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isMonth(month) || (role && hr.role !== role)) return REFUSED
  const { error } = await hr.supabase.rpc(name, { run: `${month}-01`, ...more })
  // Dashboards and the staff records name the payroll as well.
  revalidatePath('/', 'layout')
  return error ? payrollProblem(error) : { done }
}

export async function startMonth(month: string): Promise<ActionOutcome> {
  const result = await change('prepare_payroll', month, {}, '')
  if (result.error) return result
  redirect(`/payroll/${month}`)
}
export const workOutAgain = async (month: string) => change('prepare_payroll', month, {}, 'Worked out again from the staff records')

export async function submitMonth(month: string, seen: number): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isMonth(month) || !Number.isInteger(seen)) return REFUSED
  const run = `${month}-01`, { error } = await hr.supabase.rpc('submit_payroll', { run, seen })
  // A record was changed after the month was worked out. The draft takes that over, to be looked at first.
  const changed = error?.code === 'PY008' && !(await hr.supabase.rpc('prepare_payroll', { run })).error
  revalidatePath('/', 'layout')
  if (changed) return { error: 'A staff record or a rule has changed since. The figures below are worked out again. Check them, then send the month.' }
  return error ? payrollProblem(error) : { done: 'Sent to the super admin' }
}

export const approveMonth = async (month: string, seen: number): Promise<ActionOutcome> => (Number.isInteger(seen) ? change('approve_payroll', month, { seen }, 'Approved. Salaries can be paid now.', 'super_admin') : REFUSED)

export async function reopenMonth(month: string, answer: string): Promise<ActionOutcome> {
  if (typeof answer !== 'string') return REFUSED
  return answer.trim().length > 500 ? { error: 'Shorten the message to 500 letters.' } : change('reopen_payroll', month, { answer }, 'The month is a draft again')
}

export async function deleteMonth(month: string): Promise<ActionOutcome> {
  const result = await change('delete_payroll', month, {}, '')
  if (result.error) return result
  redirect('/payroll')
}

export async function changeSlip(slip: string, form: FormData): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(slip)) return REFUSED
  const checked = checkSlip(form)
  if ('error' in checked) return checked
  const { unpaid, more, less, note } = checked.value
  const { error } = await hr.supabase.rpc('change_payslip', { slip, unpaid, more, less, remark: note })
  if (error) return payrollProblem(error)
  revalidatePath('/payroll', 'layout')
  return { done: 'Saved and worked out again' }
}

/** `id` is made by the browser, so a second send does not pay twice. */
export async function paySalaries(month: string, id: string, form: FormData): Promise<ActionOutcome> {
  if (!isMonth(month) || !isUuid(id)) return REFUSED
  const checked = checkPayment(form, month)
  if ('error' in checked) return checked
  const { day, way, ref, slips } = checked.value
  return change('pay_salaries', month, { new_id: id, slips, day, way, ref }, 'Marked as paid, and entered under Expenses')
}

export async function undoPayment(payment: string, reason: string): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || hr.role !== 'super_admin' || !isUuid(payment) || typeof reason !== 'string') return REFUSED
  if (!reason.trim() || reason.trim().length > 200) return { error: 'Write why, in up to 200 letters.' }
  const { error } = await hr.supabase.rpc('undo_salary_payment', { payment, reason })
  if (error) return payrollProblem(error)
  revalidatePath('/', 'layout')
  return { done: 'Undone. The expense is removed as well.' }
}

export async function saveSettings(form: FormData): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr) return REFUSED
  const checked = checkSettings(form)
  if ('error' in checked) return checked
  const { pf_rate, pf_employer_rate, pf_limit, pt_slabs, pt_extra_month } = checked.value
  const { error } = await hr.supabase.rpc('set_payroll_settings', { employee_share: pf_rate, employer_share: pf_employer_rate, wage_limit: pf_limit, slabs: pt_slabs, extra_month: pt_extra_month })
  if (error) return payrollProblem(error)
  revalidatePath('/payroll', 'layout')
  return { done: 'Saved. A month in preparation takes them over when it is worked out again.' }
}
