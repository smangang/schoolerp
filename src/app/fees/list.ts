import 'server-only'
import { isUuid } from '@/lib/admission-form'
import { searchFilter } from '@/lib/search'
import type { createClient } from '@/lib/supabase/server'
import { ACCOUNT_COLUMNS } from './data'

export const SHOW = { owing: 'Owing fees', overdue: 'Overdue', all: 'Everyone' }

/** What the address of the list asks for, on the page and for Excel. */
export function readFeeFilters(one: (key: string) => string) {
  return { search: one('q').trim().slice(0, 100), place: one('place'), show: one('show') in SHOW ? (one('show') as keyof typeof SHOW) : 'owing' as const }
}

export function accountsQuery(supabase: Awaited<ReturnType<typeof createClient>>, { search, place, show }: ReturnType<typeof readFeeFilters>, from: number, to: number) {
  const [classId, sectionId] = place.split('|')
  let query = supabase.from('fee_accounts').select(ACCOUNT_COLUMNS, { count: 'exact' })
    .order('sort_order').order('class_name').order('full_name').order('id').range(from, to)
  if (isUuid(classId)) query = query.eq('class_id', classId)
  if (isUuid(sectionId)) query = query.eq('section_id', sectionId)
  const filter = searchFilter(['full_name', 'admission_no', 'guardian_name', 'guardian_phone'], search)
  // A family at the counter is found whether or not they owe anything.
  if (filter) return query.or(filter)
  return show === 'all' ? query.eq('status', 'Active') : query.gt(show === 'overdue' ? 'overdue' : 'balance', 0)
}
