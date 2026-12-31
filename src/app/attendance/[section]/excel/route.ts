import { ATTENDANCE_LABEL, attended, daysOf, isSunday, pickMonth } from '@/lib/attendance'
import { monthName } from '@/lib/fees'
import { getHolidays } from '@/lib/holiday-data'
import { holidayOn } from '@/lib/holidays'
import { refuseFile, xlsxResponse } from '@/lib/xlsx-response'
import { getMonth, getSection } from '../../section'

export async function GET(request: Request, { params }: { params: Promise<{ section: string }> }) {
  const refused = await refuseFile('super_admin', 'accountant', 'teacher')
  if (refused) return refused
  const { section } = await params
  const month = pickMonth(new URL(request.url).searchParams.get('month'))
  const name = await getSection(section)
  if (!name) return new Response('Not found', { status: 404 })
  const [rows, holidays] = await Promise.all([getMonth(section, month), getHolidays()])
  const days = daysOf(month)
  return xlsxResponse(`Attendance ${name} ${month}`, [{
    name: monthName(month),
    columns: [
      { name: 'Roll no', kind: 'number', width: 9 }, { name: 'Name', width: 30 },
      ...days.map((day) => ({ name: String(Number(day.slice(8))), width: 5, shade: isSunday(day) || Boolean(holidayOn(holidays, day)) })),
      ...['Present (P)', 'Late (Lt)', 'Absent (A)', 'Leave (Lv)', 'Days marked', 'Attended %'].map((name) => ({ name, kind: 'number' as const, width: 13 })),
    ],
    rows: rows.map((row) => {
      const marks = Object.values(row.days), number = (status: string) => marks.filter((mark) => mark === status).length
      return [row.roll_no, row.full_name, ...days.map((_, i) => row.days[i + 1] && ATTENDANCE_LABEL[row.days[i + 1]].letter), number('Present'), number('Late'), number('Absent'), number('Excused'), marks.length, attended(marks).percent]
    }),
  }])
}
