import 'server-only'
import { isUuid } from '@/lib/admission-form'
import { searchFilter } from '@/lib/search'
import { STUDENT_STATUSES } from '@/lib/students'
import type { createClient } from '@/lib/supabase/server'

/** What the address of the list asks for, on the page and for Excel. */
export function readStudentFilters(one: (key: string) => string) {
  return { status: STUDENT_STATUSES.find((known) => known === one('status')) ?? 'Active', search: one('q').trim().slice(0, 100), place: one('place') }
}

/** The students asked for, in the order of the list. `columns` must hold classes!inner(sort_order) and sections(section_name) for the order. */
export function studentsQuery(supabase: Awaited<ReturnType<typeof createClient>>, columns: string, { status, search, place }: ReturnType<typeof readStudentFilters>, from: number, to: number) {
  const [classId, sectionId = ''] = place.split('|')
  let query = supabase.from('students').select(columns, { count: 'exact' }).eq('status', status)
    .order('classes(sort_order)').order('sections(section_name)').order('roll_no').order('full_name').order('id').range(from, to)
  if (isUuid(classId)) query = query.eq('class_id', classId)
  if (sectionId === 'none') query = query.is('section_id', null)
  else if (isUuid(sectionId)) query = query.eq('section_id', sectionId)
  const filter = searchFilter(['full_name', 'admission_no', 'guardian_name', 'guardian_phone'], search)
  return filter ? query.or(filter) : query
}
