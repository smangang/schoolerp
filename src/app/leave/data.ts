import 'server-only'
import type { LeaveKind, LeaveStatus, Span } from '@/lib/leave'
import { createClient } from '@/lib/supabase/server'

export interface Leave extends Span {
  id: string
  staff_id: string
  kind: LeaveKind
  reason: string
  status: LeaveStatus
  created_at: string
  reply: string | null
  staff: { full_name: string; role: string }
}
export const LEAVE = 'id, staff_id, kind, starts, ends, half_day, reason, status, created_at, reply, staff:profiles!staff_leave_staff_id_fkey(full_name, role)'

/** The current school year, or the calendar year when none is set. */
export async function getYear(now: string): Promise<{ name: string; start_date: string; end_date: string }> {
  const { data } = await (await createClient()).from('academic_years').select('name, start_date, end_date').eq('is_current', true).maybeSingle()
  return data ?? { name: now.slice(0, 4), start_date: `${now.slice(0, 4)}-01-01`, end_date: `${now.slice(0, 4)}-12-31` }
}
