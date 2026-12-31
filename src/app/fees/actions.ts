'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { isDate } from '@/lib/dates'
import { COUNTER_MODES, FREQUENCIES, parseMoney, receiptNo, type Frequency, type PaymentMode } from '@/lib/fees'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'
import { getYear } from './data'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }

async function client(...roles: ('super_admin' | 'accountant')[]) {
  const session = await getSession()
  return session?.role && (roles as string[]).includes(session.role) && !session.mustChangePassword ? createClient() : null
}
const officeClient = () => client('super_admin', 'accountant')
const adminClient = () => client('super_admin')

function failed(what: string, error: { message: string }): ActionOutcome {
  console.error(`${what} failed:`, error.message)
  return REFUSED
}
const read = (form: FormData, key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value.trim() : ''
}
const refresh = () => revalidatePath('/fees', 'layout')

// What each class pays ------------------------------------------------------

function readFee(form: FormData) {
  const amount = parseMoney(read(form, 'amount'))
  const due_day = Number(read(form, 'due_day'))
  if (!amount) return { error: 'Enter the amount in rupees.' }
  if (!Number.isInteger(due_day) || due_day < 1 || due_day > 28) return { error: 'The due day must be from 1 to 28.' }
  return { row: { amount, due_day, optional: form.get('optional') === 'on' } }
}

export async function addFee(form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase) return REFUSED
  const fee_head = read(form, 'fee_head').replace(/\s+/g, ' ')
  const frequency = read(form, 'frequency') as Frequency
  const classes = form.getAll('classes').filter((id): id is string => typeof id === 'string' && isUuid(id))
  if (!fee_head || fee_head.length > 60) return { error: 'Enter a name for the fee, up to 60 characters.' }
  if (!FREQUENCIES.includes(frequency)) return REFUSED
  const fee = readFee(form)
  if ('error' in fee) return fee
  if (!classes.length) return { error: 'Tick the classes that pay this amount.' }
  const year = await getYear()
  if (!year) return { error: 'Set the current school year under Classes first.' }
  const { error } = await supabase.from('fee_structures').insert(classes.map((class_id) => ({ ...fee.row, class_id, fee_head, frequency, academic_year_id: year.id })))
  if (error?.code === '23505') return { error: `One of these classes already has a fee called ${fee_head}. Change it in the list below, or untick that class.` }
  if (error) return failed('Adding a fee', error)
  refresh()
  return { done: `${fee_head} added to ${classes.length === 1 ? '1 class' : `${classes.length} classes`}` }
}

export async function changeFee(id: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const fee = readFee(form)
  if ('error' in fee) return fee
  const { data, error } = await supabase.from('fee_structures').update(fee.row).eq('id', id).select('id')
  if (error) return failed('Changing a fee', error)
  if (!data.length) return REFUSED
  refresh()
  return { done: 'Saved. Bills already made stay as they are.' }
}

export async function removeFee(id: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(id)) return REFUSED
  const { error } = await supabase.from('fee_structures').delete().eq('id', id)
  if (error) return failed('Removing a fee', error)
  refresh()
  return { done: 'Fee removed' }
}

/** Starts a new school year with the fees of an earlier one. */
export async function copyFees(from: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  const year = await getYear()
  if (!supabase || !isUuid(from) || !year) return REFUSED
  const { data, error } = await supabase.from('fee_structures').select('class_id, fee_head, amount, frequency, due_day, optional').eq('academic_year_id', from)
  if (error) return failed('Reading the fees to copy', error)
  const saved = await supabase.from('fee_structures').insert(data.map((row) => ({ ...row, academic_year_id: year.id })))
  if (saved.error?.code === '23505') return { error: 'This school year already has fees. Reload the page.' }
  if (saved.error) return failed('Copying the fees', saved.error)
  refresh()
  return { done: 'Fees copied. Check the amounts before making bills.' }
}

/** One student's own amount for a fee. An empty amount goes back to what the class pays. */
export async function saveOwnFee(student: string, fee: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(student) || !isUuid(fee)) return REFUSED
  const text = read(form, 'amount')
  const note = read(form, 'note').slice(0, 200) || null
  if (!text) {
    const { error } = await supabase.from('student_fees').delete().eq('student_id', student).eq('fee_structure_id', fee)
    if (error) return failed('Removing a student fee', error)
    refresh()
    return { done: 'Back to the usual amount' }
  }
  const amount = parseMoney(text)
  if (amount === null) return { error: 'Enter the amount in rupees, or 0 if they do not pay this fee.' }
  const { error } = await supabase.from('student_fees').upsert({ student_id: student, fee_structure_id: fee, amount, note })
  if (error) return failed('Saving a student fee', error)
  refresh()
  return { done: 'Saved. New bills use this amount.' }
}

// Bills ---------------------------------------------------------------------

export async function makeBills(month: string, student: string | null, fees: { title: string; frequency: string }[]): Promise<ActionOutcome> {
  const supabase = await officeClient()
  if (!supabase || !isDate(`${month}-01`) || (student && !isUuid(student)) || !Array.isArray(fees)) return REFUSED
  if (!fees.length) return { error: 'Tick at least one fee.' }
  const { data, error } = await supabase.rpc('make_bills', {
    month: `${month}-01`, target_student: student, fees: fees.map(({ title, frequency }) => ({ title: String(title), frequency: String(frequency) })),
  })
  if (error) return failed('Making bills', error)
  refresh()
  return { done: data === 1 ? '1 bill made' : `${data} bills made` }
}

export async function addCharge(student: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(student)) return REFUSED
  const charge = read(form, 'charge').replace(/\s+/g, ' ')
  const amount = parseMoney(read(form, 'amount'))
  const due = read(form, 'due')
  if (!charge || charge.length > 60) return { error: 'Say what the charge is for, up to 60 characters.' }
  if (!amount) return { error: 'Enter the amount in rupees.' }
  if (!isDate(due)) return { error: 'Choose the date it is due.' }
  const { error } = await supabase.rpc('add_charge', { target_student: student, charge, amount, due })
  if (error) return failed('Adding a charge', error)
  refresh()
  return { done: `${charge} added` }
}

export async function setDiscount(bill: string, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(bill)) return REFUSED
  const amount = parseMoney(read(form, 'discount'))
  const reason = read(form, 'reason').slice(0, 200)
  if (amount === null) return { error: 'Enter the discount in rupees.' }
  if (amount && !reason) return { error: 'Write the reason for the discount.' }
  const { error } = await supabase.rpc('set_discount', { bill, amount, reason })
  if (error?.code === '23514') return { error: 'The discount is more than what is left to pay on this bill.' }
  if (error) return failed('Saving a discount', error)
  refresh()
  return { done: 'Discount saved' }
}

export async function removeBill(bill: string): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !isUuid(bill)) return REFUSED
  const { error } = await supabase.rpc('remove_bill', { bill })
  if (error?.code === '23503') return { error: 'A receipt mentions this bill, so it is kept. Give a discount instead.' }
  if (error) return failed('Removing a bill', error)
  refresh()
  return { done: 'Bill removed' }
}

// Payments ------------------------------------------------------------------

export interface Payment {
  /** Made once by the browser, so a second send does not take the money twice. */
  receipt: string
  student: string
  parts: { bill: string; amount: number }[]
  mode: PaymentMode
  reference: string
}

export async function collectFees({ receipt, student, parts, mode, reference }: Payment): Promise<ActionOutcome> {
  const supabase = await officeClient()
  if (!supabase || !isUuid(receipt) || !isUuid(student) || !(COUNTER_MODES as readonly string[]).includes(mode) || typeof reference !== 'string') return REFUSED
  if (!Array.isArray(parts) || !parts.length || !parts.every((part) => isUuid(part?.bill) && typeof part.amount === 'number' && part.amount > 0)) return REFUSED
  const { data, error } = await supabase.rpc('collect_fees', {
    new_receipt: receipt, target_student: student, payments: parts.map(({ bill, amount }) => ({ bill, amount })), mode, ref: reference.trim().slice(0, 60),
  })
  if (error) {
    if (['23514', '23503', 'P0002'].includes(error.code)) return { error: 'These bills changed while you were working, so no payment was saved. Reload the page and check what is owed.' }
    return failed('Taking a payment', error)
  }
  refresh()
  redirect(`/fees/receipts/${data}`)
}

export async function cancelReceipt(no: number, form: FormData): Promise<ActionOutcome> {
  const supabase = await adminClient()
  if (!supabase || !Number.isInteger(no)) return REFUSED
  const reason = read(form, 'reason').slice(0, 200)
  if (!reason) return { error: 'Write why the receipt is cancelled.' }
  const { error } = await supabase.rpc('cancel_receipt', { number: no, reason })
  if (error?.code === 'P0002') return { error: `${receiptNo(no)} is already cancelled.` }
  if (error) return failed('Cancelling a receipt', error)
  refresh()
  return { done: 'Receipt cancelled. Its bills are owed again.' }
}
