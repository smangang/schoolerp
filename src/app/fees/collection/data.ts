import 'server-only'
import type { PaymentMode } from '@/lib/fees'
import { createClient } from '@/lib/supabase/server'

export interface Taken { receipt_no: number; student: string; class_name: string; total: number; mode: PaymentMode; reference: string | null; collected_by: string | null; paid_at: string; cancelled: boolean }
export interface Collection { receipts: Taken[]; fees: { title: string; total: number }[] }

export async function getCollection(from: string, to: string): Promise<Collection> {
  const { data, error } = await (await createClient()).rpc('fee_collection', { from_day: from, to_day: to })
  if (error) throw new Error(`Reading the collection failed: ${error.message}`)
  return data
}
