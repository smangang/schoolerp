import 'server-only'
import { isUuid } from '@/lib/admission-form'
import { matches, one, searchOf, type Query } from '@/lib/paging'
import { KINDS, staffNo, STAFF_KIND_LABEL, type Contract, type Employee, type PayLine, type StaffKind } from '@/lib/payroll'
import type { Education, Job, StaffDocument } from '@/lib/staff-details'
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

/** Education, earlier jobs and documents, the latest first. */
export async function getBackground(id: string): Promise<{ education: Education[]; jobs: Job[]; documents: StaffDocument[] }> {
  if (!isUuid(id)) return { education: [], jobs: [], documents: [] }
  const supabase = await createClient()
  const [education, jobs, documents] = await Promise.all([
    supabase.from('staff_education').select('id, level, name, subjects, institute, year, result, number, file_paths').eq('employee_id', id).order('year', { ascending: false, nullsFirst: false }).order('created_at').returns<Education[]>(),
    supabase.from('staff_jobs').select('id, employer, job_title, starts, ends, teaching, detail, file_paths').eq('employee_id', id).order('starts', { ascending: false }).order('created_at').returns<Job[]>(),
    supabase.from('staff_documents').select('id, kind, title, number, valid_until, file_paths').eq('employee_id', id).order('added_at', { ascending: false }).order('id').returns<StaffDocument[]>(),
  ])
  const error = education.error ?? jobs.error ?? documents.error
  if (error) throw new Error(`Reading the details of a staff record failed: ${error.message}`)
  return { education: education.data!, jobs: jobs.data!, documents: documents.data! }
}

export interface Salary { starts: string; basic: number; da: number; allowances: PayLine[]; deductions: PayLine[]; set_at: string }
export interface Advance { id: string; given_on: string; amount: number; monthly: number; note: string | null; closed: boolean; left: number }

/** Who is asked for, on the page and for Excel. */
export const STAFF_SHOW: Record<string, string> = { ...Object.fromEntries(KINDS.map((kind) => [kind, `${STAFF_KIND_LABEL[kind]} staff`])), left: 'No longer here' }
export const readStaffFilters = (query: Query) => ({ q: searchOf(query), show: Object.hasOwn(STAFF_SHOW, one(query, 'show')) ? one(query, 'show') : '' })
/** In which part of the list someone stands: their kind, or `left`. */
export const staffGroup = ({ kind, left_on }: Pick<StaffRow, 'kind' | 'left_on'>, now: string): string => (left_on && left_on < now ? 'left' : kind)
export const pickStaff = (staff: StaffRow[], { q, show }: { q: string; show: string }, now: string) =>
  staff.filter((row) => (!show || staffGroup(row, now) === show) && matches(q, row.name, staffNo(row.no), row.job, row.phone))
