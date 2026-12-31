import 'server-only'
import { isUuid } from '@/lib/admission-form'
import { paperName } from '@/lib/exams'
import { createClient } from '@/lib/supabase/server'

interface SubjectName { name: string; type: 'Theory' | 'Practical' }
export interface Homework {
  id: string
  teacher_id: string
  title: string
  description: string | null
  due_date: string | null
  assigned_on: string
  attachment_paths: string[]
  classes: { name: string }
  sections: { section_name: string } | null
  subjects: SubjectName
  profiles: { full_name: string } | null
}
export const HOMEWORK = 'id, teacher_id, title, description, due_date, assigned_on, attachment_paths, classes(name), sections(section_name), subjects(name, type), profiles(full_name)'

export const whoFor = ({ classes, sections }: Pick<Homework, 'classes' | 'sections'>) => (sections ? `${classes.name} ${sections.section_name}` : `${classes.name}, all sections`)

export async function getHomework(id: string): Promise<Homework | null> {
  if (!isUuid(id)) return null
  const { data, error } = await (await createClient()).from('homework').select(HOMEWORK).eq('id', id).maybeSingle<Homework>()
  if (error) throw new Error(`Reading homework failed: ${error.message}`)
  return data
}

/** A subject this teacher takes, in one section or in the whole class. The value is "<subject> <section or all>". */
export interface Target { value: string; label: string }

interface ClassRow { name: string; sort_order: number; sections: { id: string; section_name: string }[] }

export async function getTargets(teacher: string): Promise<Target[]> {
  const supabase = await createClient()
  const [own, lessons] = await Promise.all([
    supabase.from('subjects').select('id, name, type, classes(name, sort_order, sections(id, section_name))').eq('teacher_id', teacher)
      .returns<(SubjectName & { id: string; classes: ClassRow })[]>(),
    supabase.from('timetables').select('sections(id, section_name, classes(name, sort_order)), subjects(id, name, type)').eq('teacher_id', teacher)
      .returns<{ sections: { id: string; section_name: string; classes: Omit<ClassRow, 'sections'> }; subjects: SubjectName & { id: string } }[]>(),
  ])
  const error = own.error ?? lessons.error
  if (error) throw new Error(`Reading a teacher's subjects failed: ${error.message}`)
  const found = new Map<string, Target & { order: number; section: string }>()
  const add = (subject: SubjectName & { id: string }, row: Omit<ClassRow, 'sections'>, section: { id: string; section_name: string } | null) => {
    const value = `${subject.id} ${section?.id ?? 'all'}`
    found.set(value, { value, order: row.sort_order, section: section?.section_name ?? '', label: `${row.name}${section ? ` ${section.section_name}` : ', all sections'}, ${paperName(subject)}` })
  }
  for (const subject of own.data!) {
    if (subject.classes.sections.length > 1) add(subject, subject.classes, null)
    for (const section of subject.classes.sections) add(subject, subject.classes, section)
  }
  for (const { sections, subjects } of lessons.data!) add(subjects, sections.classes, sections)
  return [...found.values()].sort((a, b) => a.order - b.order || a.section.localeCompare(b.section) || a.label.localeCompare(b.label)).map(({ value, label }) => ({ value, label }))
}
