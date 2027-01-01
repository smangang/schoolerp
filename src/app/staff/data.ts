import 'server-only'
import type { Contract, Employee, PayLine, StaffKind } from '@/lib/payroll'
import type { StaffRole } from '@/lib/staff-roles'
import { createClient } from '@/lib/supabase/server'

export interface StaffRow { id: string; no: number; name: string; kind: StaffKind; job: string; contract: Contract; phone: string | null; joined_on: string; left_on: string | null; bank: boolean; salary: number | null }
export interface FreeAccount { id: string; name: string; role: StaffRole; phone: string | null }

export async function getStaff(): Promise<{ staff: StaffRow[]; accounts: FreeAccount[] }> {
  const { data, error } = await (await createClient()).rpc('staff_list')
  if (error) throw new Error(`Reading the staff records failed: ${error.message}`)
  return data ?? { staff: [], accounts: [] }
}

export async function getEmployee(id: string): Promise<Employee | null> {
  const { data, error } = await (await createClient()).from('employees').select('*').eq('id', id).maybeSingle<Employee>()
  if (error) throw new Error(`Reading a staff record failed: ${error.message}`)
  return data
}

export interface Salary { starts: string; basic: number; da: number; allowances: PayLine[]; deductions: PayLine[]; set_at: string }
export interface Advance { id: string; given_on: string; amount: number; monthly: number; note: string | null; closed: boolean; left: number }
