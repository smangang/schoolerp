import 'server-only'
import { MODE_LABEL, receiptNo, type PaymentMode } from '@/lib/fees'
import { matches, one, searchOf, type Query } from '@/lib/paging'
import { createClient } from '@/lib/supabase/server'

export interface Taken { receipt_no: number; student: string; class_name: string; total: number; mode: PaymentMode; reference: string | null; collected_by: string | null; paid_at: string; cancelled: boolean }
export interface Collection { receipts: Taken[]; fees: { title: string; total: number }[] }

export async function getCollection(from: string, to: string): Promise<Collection> {
  const { data, error } = await (await createClient()).rpc('fee_collection', { from_day: from, to_day: to })
  if (error) throw new Error(`Reading the collection failed: ${error.message}`)
  return data
}

/** What the list of receipts is narrowed to, on the page and for Excel. */
export const readReceiptFilters = (query: Query) => ({ q: searchOf(query), mode: Object.hasOwn(MODE_LABEL, one(query, 'mode')) ? one(query, 'mode') : '' })
export const pickReceipts = (receipts: Taken[], { q, mode }: { q: string; mode: string }) =>
  receipts.filter((row) => (!mode || row.mode === mode) && matches(q, row.student, receiptNo(row.receipt_no), row.reference))
