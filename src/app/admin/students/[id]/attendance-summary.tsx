import { attended, ATTENDANCE_LABEL, type AttendanceStatus } from '@/lib/attendance'
import { formatDate, today } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'

const RECENT = 5

/** This school year so far, or the last 12 months when no year is set. Newest first. */
export async function getYearAttendance(studentId: string) {
  const supabase = await createClient()
  const { data: year } = await supabase.from('academic_years').select('name, start_date, end_date').eq('is_current', true).maybeSingle()
  const now = today()
  const from = year?.start_date ?? `${Number(now.slice(0, 4)) - 1}${now.slice(4).replace('-02-29', '-02-28')}`
  const { data, error } = await supabase.from('attendance').select('date, status').eq('student_id', studentId)
    .gte('date', from).lte('date', year?.end_date ?? now).order('date', { ascending: false }).returns<{ date: string; status: AttendanceStatus }[]>()
  if (error) throw new Error(`Reading a student's attendance failed: ${error.message}`)
  return { days: data, period: year ? `School year ${year.name}` : 'Last 12 months' }
}

export async function AttendanceSummary({ studentId }: { studentId: string }) {
  const { days: data, period } = await getYearAttendance(studentId)
  const total = attended(data.map(({ status }) => status))
  const away = data.filter(({ status }) => status !== 'Present')
  return (
    <section aria-labelledby="attendance">
      <h2 id="attendance" className="text-xl font-bold">Attendance</h2>
      <p className="text-muted-foreground">{period}</p>
      {total.days ? <p>{total.percent}%, {total.came} of {total.days} days</p> : <p>Not marked yet</p>}
      {away.length > 0 && (
        <ul className="mt-2">
          {away.slice(0, RECENT).map(({ date, status }) => <li key={date} className="border-t py-1.5">{formatDate(date)}, {ATTENDANCE_LABEL[status].label.toLowerCase()}</li>)}
        </ul>
      )}
    </section>
  )
}
