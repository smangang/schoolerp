import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { isList, type Person } from '@/lib/whatsapp-lists'

export interface FullList { ready: boolean; online: boolean; name: string; people: Person[] }

/** One list with its people, or null when there is none or it is not for this person. */
export async function readList(list: string): Promise<FullList | null> {
  if (!isList(list)) return null
  const { data, error } = await (await createClient()).rpc('whatsapp_list', { list })
  if (error?.code === '42501' || error?.code === 'P0002') return null
  if (error) throw new Error(`Reading a WhatsApp list failed: ${error.message}`)
  return data as FullList
}
