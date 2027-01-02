'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkAdvance, checkEmployee, checkSalary, isMonth, wholeRupees } from '@/lib/payroll'
import { hrClient, payrollProblem } from '@/lib/payroll-client'
import { removeFiles } from '@/lib/store-files'
import type { ActionOutcome } from '@/lib/use-action'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const OWN = { error: 'Only the super admin keeps your own record.' }

export async function addEmployee(id: string, form: FormData): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(id)) return REFUSED
  const checked = checkEmployee(form)
  if ('error' in checked) return checked
  if (hr.role !== 'super_admin' && checked.value.profile_id === hr.id) return OWN
  // The number is given by the database. An id that is there already comes from a second send.
  const { error } = await hr.supabase.from('employees').insert({ id, employee_no: 1, ...checked.value })
  if (error && !(error.code === '23505' && error.message.includes('employees_pkey'))) return saveProblem(error)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/${id}`)
}

export async function changeEmployee(id: string, form: FormData): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(id)) return REFUSED
  const checked = checkEmployee(form)
  if ('error' in checked) return checked
  const { data, error } = await hr.supabase.from('employees').update(checked.value).eq('id', id).select('id')
  if (error) return saveProblem(error)
  if (!data.length) return OWN
  revalidatePath('/staff', 'layout')
  redirect(`/staff/${id}`)
}

function saveProblem(error: { code: string; message: string }): ActionOutcome {
  if (error.code === '23505') return { error: 'This sign-in account already belongs to another staff record.' }
  console.error('Saving a staff record failed:', error.message)
  return REFUSED
}

export async function deleteEmployee(id: string): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(id)) return REFUSED
  const papers = await Promise.all((['staff_education', 'staff_jobs', 'staff_documents'] as const).map((table) => hr.supabase.from(table).select('file_paths').eq('employee_id', id).returns<{ file_paths: string[] }[]>()))
  const { data, error } = await hr.supabase.from('employees').delete().eq('id', id).select('id')
  if (error?.code === '23503') return { error: 'This person has payslips or advances, so the record stays. Enter the last day of work instead.' }
  if (error || !data.length) return error ? saveProblem(error) : OWN
  await removeFiles(hr.supabase, 'staff', papers.flatMap(({ data }) => data ?? []).flatMap(({ file_paths }) => file_paths))
  revalidatePath('/staff', 'layout')
  redirect('/staff')
}

export async function setSalary(id: string, form: FormData): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(id)) return REFUSED
  const checked = checkSalary(form)
  if ('error' in checked) return checked
  const { starts, basic, da, allowances, deductions } = checked.value
  const { error } = await hr.supabase.rpc('set_salary', { employee: id, from_month: starts, basic_pay: basic, dearness: da, extra_pay: allowances, held_back: deductions })
  if (error) return payrollProblem(error)
  revalidatePath('/staff', 'layout')
  return { done: 'Salary saved' }
}

export async function deleteSalary(id: string, starts: string): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(id) || typeof starts !== 'string' || !isMonth(starts.slice(0, 7))) return REFUSED
  const { error } = await hr.supabase.rpc('delete_salary', { employee: id, from_month: `${starts.slice(0, 7)}-01` })
  if (error) return payrollProblem(error)
  revalidatePath('/staff', 'layout')
  return { done: 'Removed' }
}

/** `advance` is made by the browser, so a second send does not note it twice. */
export async function addAdvance(id: string, advance: string, form: FormData): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(id) || !isUuid(advance)) return REFUSED
  const checked = checkAdvance(form)
  if ('error' in checked) return checked
  const { given_on, amount, monthly, note } = checked.value
  const { error } = await hr.supabase.rpc('add_advance', { new_id: advance, employee: id, day: given_on, total: amount, each_month: monthly, remark: note })
  if (error) return payrollProblem(error)
  revalidatePath('/staff', 'layout')
  return { done: 'Advance noted' }
}

export async function changeAdvance(advance: string, monthly: string, finish: boolean): Promise<ActionOutcome> {
  const hr = await hrClient()
  if (!hr || !isUuid(advance) || typeof monthly !== 'string' || typeof finish !== 'boolean') return REFUSED
  const amount = wholeRupees(monthly)
  if (amount === null) return { error: 'Enter the monthly amount in whole rupees. 0 pauses it.' }
  const { error } = await hr.supabase.rpc('change_advance', { advance, each_month: amount, finish })
  if (error) return payrollProblem(error)
  revalidatePath('/staff', 'layout')
  return { done: finish ? 'Ended. Nothing more is held back.' : 'Saved' }
}
