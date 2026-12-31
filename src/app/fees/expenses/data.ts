import 'server-only'
import { cache } from 'react'
import { today } from '@/lib/dates'
import { categoryChoices, type ExpenseText } from '@/lib/expenses'
import type { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'

export interface Expense extends ExpenseText {
  id: string
  expense_no: number
  bill_paths: string[]
  entered_by: string
  created_at: string
  changed_at: string | null
  removed_at: string | null
  remove_reason: string | null
  enterer: { full_name: string } | null
  changer: { full_name: string } | null
  remover: { full_name: string } | null
}

export const getExpense = cache(async (text: string): Promise<Expense | null> => {
  if (!/^\d{1,9}$/.test(text)) return null
  const { data, error } = await (await createClient()).from('expenses')
    .select('id, expense_no, spent_on, category, paid_to, amount, paid_by, reference, note, bill_paths, entered_by, created_at, changed_at, removed_at, remove_reason, enterer:profiles!expenses_entered_by_fkey(full_name), changer:profiles!expenses_changed_by_fkey(full_name), remover:profiles!expenses_removed_by_fkey(full_name)')
    .eq('expense_no', Number(text)).maybeSingle<Expense>()
  if (error) throw new Error(`Reading an expense failed: ${error.message}`)
  return data
})

/** The same rule as change_expense in the database, which has the last word. */
export const canChange = (expense: Expense, session: Awaited<ReturnType<typeof getSession>>) =>
  !expense.removed_at && (session?.role === 'super_admin' || (expense.entered_by === session?.id && today(new Date(expense.created_at)) === today()))

export async function getCategories(): Promise<string[]> {
  const { data, error } = await (await createClient()).rpc('expense_categories')
  if (error) throw new Error(`Reading the kinds of expense failed: ${error.message}`)
  return categoryChoices(data as string[])
}

export interface ListedExpense extends ExpenseText { expense_no: number; bills: number; removed: boolean }

export async function getExpenses(from: string, to: string): Promise<ListedExpense[]> {
  const { data, error } = await (await createClient()).rpc('expense_list', { from_day: from, to_day: to })
  if (error) throw new Error(`Reading the expenses failed: ${error.message}`)
  return data
}
