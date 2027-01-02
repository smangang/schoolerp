import { today } from '@/lib/dates'
import { CONTRACT_LABEL, staffNo, STAFF_KIND_LABEL, TEACHER_LEVEL_LABEL, type Employee } from '@/lib/payroll'
import { DOCUMENT_LABEL, EDUCATION_LABEL, experience, type Education, type Job, type StaffDocument } from '@/lib/staff-details'
import { createClient } from '@/lib/supabase/server'
import { getTimings } from '@/lib/timing-data'
import { schoolHours } from '@/lib/timings'
import { refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import { getStaff, pickStaff, readStaffFilters } from '../data'

type Row = Employee & { staff_education: Education[]; staff_jobs: Job[]; staff_documents: StaffDocument[] }

export async function GET(request: Request) {
  const refused = await refuseFile('super_admin', 'hr')
  if (refused) return refused
  const [{ staff }, { data, error }, timings] = await Promise.all([getStaff(), (await createClient()).from('employees').select('*, staff_education(*), staff_jobs(*), staff_documents(*)').order('full_name').order('id').returns<Row[]>(), getTimings()])
  if (error) throw new Error(`Reading the staff records failed: ${error.message}`)
  // Everyone, or the people the screen shows.
  const salary = new Map(pickStaff(staff, readStaffFilters(Object.fromEntries(new URL(request.url).searchParams)), today()).map((row) => [row.id, row.salary]))
  const rows = data.filter(({ id }) => salary.has(id))
  const hours = schoolHours(timings, today())
  const who = (row: Row) => [staffNo(row.employee_no), row.full_name], WHO = [{ name: 'No.', width: 9 }, { name: 'Name', width: 28 }]
  return xlsxResponse(`Staff records ${today()}`, [{
    name: 'Staff',
    columns: [
      { name: 'No.', width: 9 }, { name: 'Name', width: 28 }, { name: 'Kind', width: 14 }, { name: 'Job', width: 20 }, { name: 'Employed as', width: 13 }, { name: 'Joined on', kind: 'date' }, { name: 'Last day', kind: 'date' }, { name: 'Phone', width: 15 },
      { name: 'Date of birth', kind: 'date' }, { name: 'Gender', width: 10 }, { name: 'Father, mother or spouse', width: 26 }, { name: 'Marital status', width: 13 }, { name: 'Blood group', width: 11 }, { name: 'Email', width: 28 }, { name: 'Department', width: 14 }, { name: 'Hours of work', width: 36 }, { name: 'Highest qualification', width: 22 }, { name: 'Teaches as', width: 30 }, { name: 'Subjects', width: 26 }, { name: 'Experience (years)', kind: 'number', width: 17 }, { name: 'Address', width: 30 }, { name: 'Permanent address', width: 30 }, { name: 'Emergency contact', width: 24 }, { name: 'Bank', width: 18 }, { name: 'Account number', width: 20 }, { name: 'IFSC', width: 14 }, { name: 'PAN', width: 13 }, { name: 'UAN', width: 15 },
      { name: 'Monthly salary (₹)', kind: 'money', total: true },
    ],
    rows: rows.map((row) => [staffNo(row.employee_no), row.full_name, STAFF_KIND_LABEL[row.kind], row.job_title, CONTRACT_LABEL[row.contract], row.joined_on, row.left_on, row.phone, row.birth_date, row.gender, row.relative_name, row.marital_status, row.blood_group, row.email, row.department, row.work_hours ?? hours, row.qualification, row.teacher_level && TEACHER_LEVEL_LABEL[row.teacher_level], row.teaches, Math.round(experience(row, row.staff_jobs).total / 1.2) / 10, row.address, row.home_address, row.emergency_contact, row.bank_name, row.bank_account, row.bank_ifsc, row.pan, row.uan, salary.get(row.id) ?? null]),
  }, {
    name: 'Education',
    columns: [...WHO, { name: 'Kind', width: 30 }, { name: 'Degree or course', width: 24 }, { name: 'Subjects', width: 26 }, { name: 'College or board', width: 30 }, { name: 'Year', width: 8 }, { name: 'Result', width: 14 }, { name: 'Certificate number', width: 20 }, { name: 'Papers attached', width: 15 }],
    rows: rows.flatMap((row) => row.staff_education.sort((a, b) => (a.year ?? 0) - (b.year ?? 0)).map((one) => [...who(row), EDUCATION_LABEL[one.level], one.name, one.subjects, one.institute, one.year && String(one.year), one.result, one.number, one.file_paths.length ? 'Yes' : 'No'])),
  }, {
    name: 'Earlier jobs',
    columns: [...WHO, { name: 'Employer', width: 30 }, { name: 'Job', width: 20 }, { name: 'First day', kind: 'date' }, { name: 'Last day', kind: 'date' }, { name: 'Teaching', width: 10 }, { name: 'Classes, subjects or work', width: 36 }, { name: 'Papers attached', width: 15 }],
    rows: rows.flatMap((row) => row.staff_jobs.sort((a, b) => a.starts.localeCompare(b.starts)).map((one) => [...who(row), one.employer, one.job_title, one.starts, one.ends, one.teaching ? 'Yes' : 'No', one.detail, one.file_paths.length ? 'Yes' : 'No'])),
  }, {
    name: 'Documents',
    columns: [...WHO, { name: 'Document', width: 30 }, { name: 'More about it', width: 26 }, { name: 'Number', width: 20 }, { name: 'Valid until', kind: 'date' }],
    rows: rows.flatMap((row) => row.staff_documents.map((one) => [...who(row), DOCUMENT_LABEL[one.kind], one.title, one.number, one.valid_until])),
  }])
}
