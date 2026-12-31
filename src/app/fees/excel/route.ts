import { today } from '@/lib/dates'
import { STUDENT_STATUS_LABEL, type StudentStatus } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'
import { readAll, refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import type { Account } from '../data'
import { accountsQuery, readFeeFilters } from '../list'

export async function GET(request: Request) {
  const refused = await refuseFile('super_admin', 'accountant')
  if (refused) return refused
  const params = new URL(request.url).searchParams
  const filters = readFeeFilters((key) => params.get(key) ?? '')
  const supabase = await createClient()
  const rows = await readAll((from, to) => accountsQuery(supabase, filters, from, to).returns<Account[]>())
  return xlsxResponse(`Fees owed ${today()}`, [{
    name: 'Fees owed',
    columns: [
      { name: 'Admission no', width: 16 }, { name: 'Name', width: 30 }, { name: 'Class', width: 14 }, { name: 'Parent name', width: 26 }, { name: 'Phone', width: 16 }, { name: 'Status', width: 14 },
      { name: 'Owed (₹)', kind: 'money', total: true }, { name: 'Overdue (₹)', kind: 'money', total: true }, { name: 'Overdue since', kind: 'date', width: 14 },
    ],
    rows: rows.map((row) => [row.admission_no, row.full_name, row.class_name, row.guardian_name, row.guardian_phone, STUDENT_STATUS_LABEL[row.status as StudentStatus], row.balance, row.overdue, row.overdue_since]),
  }])
}
