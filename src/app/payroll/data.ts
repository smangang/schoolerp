import 'server-only'
import type { PaidBy } from '@/lib/expenses'
import { isMonth, type PayrollMonth, type PayrollSettings, type PayrollStatus, type Payslip } from '@/lib/payroll'
import { createClient } from '@/lib/supabase/server'

export const SLIP = 'id, month, employee_id, person, unpaid_days, extras, cuts, note, leave_days, days, earnings, deductions, gross, pf, pf_employer, pt, net, payment_id'

export async function getMonths(): Promise<PayrollMonth[]> {
  const { data, error } = await (await createClient()).rpc('payroll_summary')
  if (error) throw new Error(`Reading the payroll failed: ${error.message}`)
  return data ?? []
}

interface Named { full_name: string }
export interface Run { month: string; status: PayrollStatus; reply: string | null; prepared_at: string; submitted_at: string | null; approved_at: string | null; preparer: Named | null; submitter: Named | null; approver: Named | null }
export interface Payment { id: string; paid_on: string; method: PaidBy; reference: string | null; total: number; created_at: string; undone_at: string | null; undo_reason: string | null; payer: Named | null }

/** One month with everyone on it, and the last payslip before it of each person. Null when there is none. */
export async function getRun(text: string) {
  if (!isMonth(text)) return null
  const supabase = await createClient(), month = `${text}-01`
  const { data: run, error } = await supabase.from('payroll_runs')
    .select('month, status, reply, prepared_at, submitted_at, approved_at, preparer:profiles!payroll_runs_prepared_by_fkey(full_name), submitter:profiles!payroll_runs_submitted_by_fkey(full_name), approver:profiles!payroll_runs_approved_by_fkey(full_name)')
    .eq('month', month).maybeSingle<Run>()
  if (error) throw new Error(`Reading the payroll failed: ${error.message}`)
  if (!run) return null
  const { data: earlier, error: failed } = await supabase.from('payroll_runs').select('month').lt('month', month).order('month', { ascending: false }).limit(1)
  if (failed) throw new Error(`Reading the payroll failed: ${failed.message}`)
  const slipsOf = (one: string) => supabase.from('payslips').select(SLIP).eq('month', one).order('person->>name').order('id').returns<Payslip[]>()
  const [slips, before, payments] = await Promise.all([
    slipsOf(month), earlier[0] ? slipsOf(earlier[0].month) : null,
    supabase.from('payroll_payments').select('id, paid_on, method, reference, total, created_at, undone_at, undo_reason, payer:profiles!payroll_payments_paid_by_fkey(full_name)').eq('month', month).order('created_at').returns<Payment[]>(),
  ])
  const problem = slips.error ?? before?.error ?? payments.error
  if (problem) throw new Error(`Reading the payroll failed: ${problem.message}`)
  return { run, slips: slips.data!, before: new Map((before?.data ?? []).map((slip) => [slip.employee_id, slip])), payments: payments.data! }
}

export async function getSettings(): Promise<PayrollSettings> {
  const { data, error } = await (await createClient()).from('payroll_settings').select('pf_rate, pf_employer_rate, pf_limit, pt_slabs, pt_extra_month').single<PayrollSettings>()
  if (error) throw new Error(`Reading the payroll rules failed: ${error.message}`)
  return data
}
