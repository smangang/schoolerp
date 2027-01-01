import 'server-only'
import { cache } from 'react'
import { today } from '@/lib/dates'
import { readDays } from '@/lib/day-range'
import { attendanceReport, duesReport, examsReport, moneyReport, owingReport, studentsReport, type AttendanceData, type Days, type DuesData, type ExamData, type MoneyData, type Owing, type Report, type ReportKey, type StudentsData } from '@/lib/reports'
import { createClient } from '@/lib/supabase/server'
import { readAll } from '@/lib/xlsx-response'

async function ask<T>(name: string, args?: Record<string, string | number>): Promise<T> {
  const { data, error } = await (await createClient()).rpc(name, args)
  // The money functions answer nothing at all to anyone outside the office.
  if (error || data === null) throw new Error(`Reading ${name} failed: ${error?.message ?? 'not allowed'}`)
  return data as T
}
const between = ({ from, to }: Days) => ({ from_day: from, to_day: to })

export const getMoney = (days: Days) => ask<MoneyData>('money_report', between(days))
export const getDues = () => ask<DuesData>('dues_report')
export const getStudentNumbers = (days: Days) => ask<StudentsData>('students_report', between(days))
export const getAttendance = (days: Days) => ask<AttendanceData>('attendance_report', between(days))
/** Newest first. Teachers get only the sections they teach. */
export const getExamAverages = (days: Days, most = 20) => ask<ExamData[]>('exam_report', { ...between(days), most })

async function getOwing(): Promise<Owing[]> {
  const supabase = await createClient()
  return readAll((from, to) => supabase.from('fee_accounts').select('full_name, admission_no, class_name, guardian_name, guardian_phone, balance, overdue, overdue_since')
    .gt('balance', 0).order('sort_order').order('class_name').order('full_name').order('id').range(from, to).returns<Owing[]>())
}

const LOAD: Record<ReportKey, (days: Days) => Promise<Report>> = {
  money: async (days) => moneyReport(await getMoney(days)),
  dues: async () => duesReport(await getDues()),
  students: async (days) => studentsReport(await getStudentNumbers(days)),
  attendance: async (days) => attendanceReport(await getAttendance(days)),
  exams: async (days) => examsReport(await getExamAverages(days)),
  owing: async () => owingReport(await getOwing()),
}
export const getReport = (key: ReportKey, days: Days) => LOAD[key](days)
export const getReports = (keys: ReportKey[], days: Days) => Promise.all(keys.map((key) => getReport(key, days)))

export const getCurrentYear = cache(async () => {
  const { data, error } = await (await createClient()).from('academic_years').select('name, start_date').eq('is_current', true).maybeSingle<{ name: string; start_date: string }>()
  if (error) throw new Error(`Reading the school year failed: ${error.message}`)
  return data
})

/** The days asked for, or this school year so far. */
export async function getDays(get: (key: string) => unknown) {
  const year = await getCurrentYear(), now = today()
  const first = year && year.start_date <= now ? year.start_date : `${now.slice(0, 7)}-01`
  return { year, ...readDays(get, first) }
}
