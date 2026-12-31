import { today } from '@/lib/dates'
import { STUDENT_STATUS_LABEL, type StudentStatus } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'
import type { Column } from '@/lib/xlsx'
import { readAll, refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import { readStudentFilters, studentsQuery } from '../list'

interface Row {
  full_name: string; admission_no: string; roll_no: number | null; dob: string | null; gender: string | null; blood_group: string | null; status: StudentStatus
  guardian_name: string | null; guardian_phone: string | null; guardian_email: string | null; address: string | null
  classes: { name: string }; sections: { section_name: string } | null
}
// The headings of the import, so that the file can be changed in Excel and used there.
const COLUMNS: Column[] = [
  { name: 'Admission no', width: 16 }, { name: 'Name', width: 30 }, { name: 'Class', width: 12 }, { name: 'Section', width: 9 }, { name: 'Roll no', kind: 'number', width: 9 },
  { name: 'Date of birth', kind: 'date', width: 14 }, { name: 'Gender', width: 9 }, { name: 'Blood group', width: 12 }, { name: 'Parent name', width: 26 }, { name: 'Phone', width: 16 },
  { name: 'Email', width: 26 }, { name: 'Address', width: 45 }, { name: 'Status', width: 14 },
]

export async function GET(request: Request) {
  const refused = await refuseFile('super_admin', 'accountant')
  if (refused) return refused
  const params = new URL(request.url).searchParams
  const filters = readStudentFilters((key) => params.get(key) ?? '')
  const supabase = await createClient()
  const rows = await readAll((from, to) => studentsQuery(supabase, 'full_name, admission_no, roll_no, dob, gender, blood_group, status, guardian_name, guardian_phone, guardian_email, address, classes!inner(name, sort_order), sections(section_name)', filters, from, to).returns<Row[]>())
  return xlsxResponse(`Students ${today()}`, [{ name: 'Students', columns: COLUMNS, rows: rows.map((row) => [
    row.admission_no, row.full_name, row.classes.name, row.sections?.section_name, row.roll_no, row.dob, row.gender, row.blood_group, row.guardian_name, row.guardian_phone, row.guardian_email, row.address, STUDENT_STATUS_LABEL[row.status],
  ]) }])
}
