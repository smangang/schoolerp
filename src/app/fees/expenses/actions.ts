'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { checkExpense, expenseNo, type ExpenseText } from '@/lib/expenses'
import { checkFiles } from '@/lib/homework'
import { getSession } from '@/lib/session'
import { chosenFiles, removeFiles, storeFiles } from '@/lib/store-files'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'

const PAYROLL = { error: 'This expense comes from the payroll. Undo the payment there instead.' }
const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function clientFor(...roles: string[]) {
  const session = await getSession()
  return session && !session.mustChangePassword && roles.includes(session.role ?? '') ? createClient() : null
}

const details = (value: ExpenseText, bills: string[]) => ({
  day: value.spent_on, kind: value.category, payee: value.paid_to, total: value.amount, method: value.paid_by, ref: value.reference, remark: value.note, bills,
})

/** `id` is made once by the browser, so a second send does not enter the expense twice. */
export async function addExpense(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin', 'accountant')
  if (!supabase || !isUuid(id)) return REFUSED
  const checked = checkExpense(form)
  if ('error' in checked) return checked
  const files = chosenFiles(form)
  const problem = checkFiles(files)
  if (problem) return { error: problem }
  const stored = await storeFiles(supabase, 'expenses', id, files)
  if ('error' in stored) return stored
  const { data: number, error } = await supabase.rpc('add_expense', { new_id: id, ...details(checked.value, stored.paths) })
  // After a failure, or when an earlier send already saved the bills, these copies belong to nothing.
  // The database keeps every file that an expense names, so this can only clear unused ones.
  await removeFiles(supabase, 'expenses', stored.paths)
  if (error) {
    console.error('Adding an expense failed:', error.message)
    return REFUSED
  }
  revalidatePath('/fees/expenses', 'layout')
  redirect(`/fees/expenses/${number}`)
}

export async function changeExpense(no: number, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin', 'accountant')
  if (!supabase || !Number.isInteger(no)) return REFUSED
  const checked = checkExpense(form)
  if ('error' in checked) return checked
  const { data: before } = await supabase.from('expenses').select('id, bill_paths').eq('expense_no', no).maybeSingle<{ id: string; bill_paths: string[] }>()
  if (!before) return REFUSED
  const keep = form.getAll('keep')
  const kept = before.bill_paths.filter((path) => keep.includes(path.split('/').pop()!))
  const files = chosenFiles(form)
  const problem = checkFiles(files, kept.length)
  if (problem) return { error: problem }
  const stored = await storeFiles(supabase, 'expenses', before.id, files)
  if ('error' in stored) return stored
  const { error } = await supabase.rpc('change_expense', { number: no, ...details(checked.value, [...kept, ...stored.paths]) })
  if (error) {
    await removeFiles(supabase, 'expenses', stored.paths)
    if (error.code === 'PY001') return PAYROLL
    if (error.code === '42501') return { error: `${expenseNo(no)} can no longer be changed here. Ask the super admin.` }
    console.error('Changing an expense failed:', error.message)
    return REFUSED
  }
  await removeFiles(supabase, 'expenses', before.bill_paths.filter((path) => !kept.includes(path)))
  revalidatePath('/fees/expenses', 'layout')
  redirect(`/fees/expenses/${no}`)
}

export async function removeExpense(no: number, form: FormData): Promise<ActionOutcome> {
  const supabase = await clientFor('super_admin')
  if (!supabase || !Number.isInteger(no)) return REFUSED
  const reason = String(form.get('reason') ?? '').trim().slice(0, 200)
  if (!reason) return { error: 'Write why the expense is removed.' }
  const { error } = await supabase.rpc('remove_expense', { number: no, reason })
  if (error?.code === 'PY001') return PAYROLL
  if (error?.code === 'P0002') return { error: `${expenseNo(no)} is already removed.` }
  if (error) {
    console.error('Removing an expense failed:', error.message)
    return REFUSED
  }
  revalidatePath('/fees/expenses', 'layout')
  return { done: 'Expense removed. It no longer counts in the totals.' }
}
