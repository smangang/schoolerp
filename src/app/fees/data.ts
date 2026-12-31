import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Bill, Frequency, PaymentMode } from '@/lib/fees'

export interface Account {
  id: string
  full_name: string
  admission_no: string
  guardian_name: string | null
  guardian_phone: string | null
  status: string
  class_id: string
  class_name: string
  balance: number
  overdue: number
  overdue_since: string | null
}
export const ACCOUNT_COLUMNS = 'id, full_name, admission_no, guardian_name, guardian_phone, status, class_id, class_name, balance, overdue, overdue_since'

export const getAccount = cache(async (id: string): Promise<Account | null> => {
  const { data, error } = await (await createClient()).from('fee_accounts').select(ACCOUNT_COLUMNS).eq('id', id).maybeSingle<Account>()
  if (error) throw new Error(`Reading a fee account failed: ${error.message}`)
  return data
})

export interface SchoolYear { id: string; name: string; start_date: string; end_date: string }

export const getYear = cache(async (): Promise<SchoolYear | null> => {
  const { data, error } = await (await createClient()).from('academic_years').select('id, name, start_date, end_date').eq('is_current', true).maybeSingle<SchoolYear>()
  if (error) throw new Error(`Reading the school year failed: ${error.message}`)
  return data
})

export interface Fee {
  id: string
  class_id: string
  fee_head: string
  amount: number
  frequency: Frequency
  due_day: number
  optional: boolean
}

export async function getFees(year: string, classId?: string): Promise<Fee[]> {
  let query = (await createClient()).from('fee_structures').select('id, class_id, fee_head, amount, frequency, due_day, optional').eq('academic_year_id', year)
  if (classId) query = query.eq('class_id', classId)
  const { data, error } = await query.order('frequency').order('fee_head').returns<Fee[]>()
  if (error) throw new Error(`Reading the fees failed: ${error.message}`)
  return data
}

export interface Receipt {
  receipt_no: number
  class_name: string
  total: number
  payment_mode: PaymentMode
  reference: string | null
  paid_at: string
  cancelled_at: string | null
  cancel_reason: string | null
  students: { id: string; full_name: string; admission_no: string; guardian_name: string | null }
  collector: { full_name: string } | null
  transactions: { amount_paid: number; fee_invoices: Pick<Bill, 'title' | 'frequency' | 'month_year' | 'due_date'> }[]
}

export async function getReceipt(text: string): Promise<Receipt | null> {
  if (!/^\d{1,9}$/.test(text)) return null
  const { data, error } = await (await createClient()).from('receipts')
    .select('receipt_no, class_name, total, payment_mode, reference, paid_at, cancelled_at, cancel_reason, students(id, full_name, admission_no, guardian_name), collector:profiles!receipts_collected_by_fkey(full_name), transactions(amount_paid, fee_invoices(title, frequency, month_year, due_date))')
    .eq('receipt_no', Number(text)).maybeSingle<Receipt>()
  if (error) throw new Error(`Reading a receipt failed: ${error.message}`)
  data?.transactions.sort((a, b) => a.fee_invoices.due_date.localeCompare(b.fee_invoices.due_date) || a.fee_invoices.title.localeCompare(b.fee_invoices.title))
  return data
}
