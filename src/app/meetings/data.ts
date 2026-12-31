import 'server-only'
import { cache } from 'react'
import { isUuid } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'

export interface Meeting {
  id: string
  title: string
  note: string | null
  held_on: string
  starts: string
  ends: string
  slot_minutes: number
  meeting_classes: { class_id: string; classes: { name: string; sort_order: number } }[]
}
export const MEETING = 'id, title, note, held_on, starts, ends, slot_minutes, meeting_classes(class_id, classes(name, sort_order))'

/** Row-level security returns a teacher only the meetings of classes they teach. */
export const getMeeting = cache(async (id: string): Promise<Meeting | null> => {
  if (!isUuid(id)) return null
  const { data, error } = await (await createClient()).from('meetings').select(MEETING).eq('id', id).maybeSingle<Meeting>()
  if (error) throw new Error(`Reading a meeting failed: ${error.message}`)
  return data
})

export const classNames = ({ meeting_classes }: Pick<Meeting, 'meeting_classes'>) =>
  meeting_classes.map(({ classes }) => classes).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map(({ name }) => name).join(', ')

export interface Taken { starts: string; student: string | null; section: string | null; roll_no: number | null; phone: string | null; parent: string | null }
export interface Sheet {
  teacher: string
  away: boolean
  taken: Taken[]
  /** Those who are not booked yet. */
  students: { id: string; full_name: string; section: string }[]
}

export async function getSheet(meeting: string, teacher: string): Promise<Sheet | null> {
  if (!isUuid(teacher)) return null
  const { data, error } = await (await createClient()).rpc('meeting_sheet', { target_meeting: meeting, target_teacher: teacher })
  if (error) throw new Error(`Reading the times of a meeting failed: ${error.message}`)
  return data
}
