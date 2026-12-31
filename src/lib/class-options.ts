import 'server-only'
import type { ClassOption } from './students'
import { createClient } from './supabase/server'

interface Row {
  id: string
  name: string
  sections: { id: string; section_name: string; capacity: number | null; students: { count: number }[] }[]
}

/** Every class with its sections and how many active students each section has. */
export async function getClassOptions(): Promise<ClassOption[]> {
  const { data, error } = await (await createClient())
    .from('classes')
    .select('id, name, sections(id, section_name, capacity, students(count))')
    .eq('sections.students.status', 'Active')
    .order('sort_order').order('name').order('section_name', { referencedTable: 'sections' })
    .returns<Row[]>()
  if (error) throw new Error(`Reading classes failed: ${error.message}`)
  return data.map(({ id, name, sections }) => ({
    id, name, sections: sections.map(({ students, ...section }) => ({ ...section, students: students[0]?.count ?? 0 })),
  }))
}
