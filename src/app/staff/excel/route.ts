import { today } from '@/lib/dates'
import { CONTRACT_LABEL, staffNo, STAFF_KIND_LABEL, type Employee } from '@/lib/payroll'
import { createClient } from '@/lib/supabase/server'
import { refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import { getStaff, pickStaff, readStaffFilters } from '../data'

export async function GET(request: Request) {
  const refused = await refuseFile('super_admin', 'hr')
  if (refused) return refused
  const [{ staff }, { data, error }] = await Promise.all([getStaff(), (await createClient()).from('employees').select('*').order('full_name').returns<Employee[]>()])
  if (error) throw new Error(`Reading the staff records failed: ${error.message}`)
  // Everyone, or the people the screen shows.
  const salary = new Map(pickStaff(staff, readStaffFilters(Object.fromEntries(new URL(request.url).searchParams)), today()).map((row) => [row.id, row.salary]))
  return xlsxResponse(`Staff records ${today()}`, [{
    name: 'Staff',
    columns: [
      { name: 'No.', width: 9 }, { name: 'Name', width: 28 }, { name: 'Kind', width: 14 }, { name: 'Job', width: 20 }, { name: 'Employed as', width: 13 }, { name: 'Joined on', kind: 'date' }, { name: 'Last day', kind: 'date' }, { name: 'Phone', width: 15 },
      { name: 'Date of birth', kind: 'date' }, { name: 'Qualification', width: 20 }, { name: 'Address', width: 30 }, { name: 'Emergency contact', width: 24 }, { name: 'Bank', width: 18 }, { name: 'Account number', width: 20 }, { name: 'IFSC', width: 14 }, { name: 'PAN', width: 13 }, { name: 'UAN', width: 15 },
      { name: 'Monthly salary (₹)', kind: 'money', total: true },
    ],
    rows: data.filter(({ id }) => salary.has(id)).map((row) => [staffNo(row.employee_no), row.full_name, STAFF_KIND_LABEL[row.kind], row.job_title, CONTRACT_LABEL[row.contract], row.joined_on, row.left_on, row.phone, row.birth_date, row.qualification, row.address, row.emergency_contact, row.bank_name, row.bank_account, row.bank_ifsc, row.pan, row.uan, salary.get(row.id) ?? null]),
  }])
}
