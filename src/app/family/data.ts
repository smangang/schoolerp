import 'server-only'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { EXAM, type Exam } from '@/app/exams/data'
import type { ExamPaper, ResultRow } from '@/lib/exams'
import type { StudentStatus } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'

export interface Child {
  id: string
  full_name: string
  photo_path: string | null
  status: StudentStatus
  class_id: string
  section_id: string | null
  classes: { name: string }
  sections: { section_name: string } | null
}

/** Row-level security returns a parent only their own children, and a student only their own record. */
export const getChildren = cache(async (): Promise<Child[]> => {
  const { data, error } = await (await createClient()).from('students')
    .select('id, full_name, photo_path, status, class_id, section_id, classes(name), sections(section_name)').order('full_name').order('id').returns<Child[]>()
  if (error) throw new Error(`Reading a parent's children failed: ${error.message}`)
  return data
})

export async function getChild(id: string): Promise<Child> {
  const child = (await getChildren()).find((one) => one.id === id)
  if (!child) notFound()
  return child
}

export const className = ({ classes, sections }: Pick<Child, 'classes' | 'sections'>) => [classes.name, sections?.section_name].filter(Boolean).join(' ')

/** The published exams this child has marks in, newest first. */
export async function getChildExams(student: string): Promise<Exam[]> {
  const { data, error } = await (await createClient()).from('exam_marks').select(`exams(${EXAM})`).eq('student_id', student).returns<{ exams: Exam }[]>()
  if (error) throw new Error(`Reading a child's exams failed: ${error.message}`)
  return [...new Map(data.map(({ exams }) => [exams.id, exams])).values()].sort((a, b) => b.published_at!.localeCompare(a.published_at!))
}

export interface ChildResult { section: string; papers: ExamPaper[]; student: ResultRow }

export async function getChildResult(exam: string, student: string): Promise<ChildResult | null> {
  const { data, error } = await (await createClient()).rpc('child_result', { target_exam: exam, target_student: student })
  if (error) throw new Error(`Reading a child's result failed: ${error.message}`)
  return data
}

export interface ChildRemark { id: string; body: string; author: string; created_at: string }

/** The remarks teachers have shared with the family, newest first. */
export async function getRemarks(student: string): Promise<ChildRemark[]> {
  const { data, error } = await (await createClient()).rpc('family_remarks', { target_student: student })
  if (error) throw new Error(`Reading a child's remarks failed: ${error.message}`)
  return data as ChildRemark[]
}

export interface ChildMeeting {
  id: string
  title: string
  note: string | null
  held_on: string
  starts: string
  ends: string
  slot_minutes: number
  open: boolean
  busy: string[]
  teachers: { id: string; full_name: string; subjects: string; away: boolean; taken: string[]; booked: string | null }[]
}

/** The coming parent-teacher meetings of a child, for the parents. */
export async function getMeetings(student: string): Promise<ChildMeeting[]> {
  const { data, error } = await (await createClient()).rpc('family_meetings', { target_student: student })
  if (error) throw new Error(`Reading a child's meetings failed: ${error.message}`)
  return data as ChildMeeting[]
}

export interface ChildBill { id: string; title: string; frequency: 'Monthly' | 'Quarterly' | 'Annual' | null; month_year: string | null; amount_paid: number; balance: number; due_date: string }

/** What is still to pay, oldest first. */
export async function getUnpaid(student: string): Promise<ChildBill[]> {
  const { data, error } = await (await createClient()).from('fee_invoices').select('id, title, frequency, month_year, amount_paid, balance, due_date')
    .eq('student_id', student).gt('balance', 0).order('due_date').order('title').returns<ChildBill[]>()
  if (error) throw new Error(`Reading a child's bills failed: ${error.message}`)
  return data
}
