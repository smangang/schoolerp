import 'server-only'
import { buttonVariants } from '@/components/ui/button'
import { today } from '@/lib/dates'
import { calendarYears, holidaysOf, type CalendarYear } from '@/lib/holiday-calendar'
import { getHolidays } from '@/lib/holiday-data'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import { makeTheme } from '@/lib/theme'
import { getSchoolColors } from '@/lib/theme-data'
import { CalendarPdf } from './calendar-pdf'

/** The school years, or this calendar year while the school has not entered any. */
async function getYears(): Promise<CalendarYear[]> {
  const { data, error } = await (await createClient()).from('academic_years').select('id, name, start_date, end_date').returns<CalendarYear[]>()
  if (error) throw new Error(`Reading the school years failed: ${error.message}`)
  const year = today().slice(0, 4)
  return data.length ? data : [{ id: year, name: year, start_date: `${year}-01-01`, end_date: `${year}-12-31` }]
}

/** One button for each year that has holidays and is not over. `path` is where the file is for this person. */
export async function CalendarLinks({ path }: { path: string }) {
  const years = calendarYears(await getYears(), await getHolidays(), today())
  return years.length > 0 && (
    <div className="flex flex-wrap gap-3">
      {years.map(({ id, name }) => <a key={id} href={`${path}?year=${id}`} download className={buttonVariants({ variant: 'outline' })}>Calendar {name} as PDF</a>)}
    </div>
  )
}

export async function calendarFile(request: Request): Promise<Response> {
  const asked = new URL(request.url).searchParams.get('year'), [all, holidays] = await Promise.all([getYears(), getHolidays()])
  const year = asked ? all.find(({ id }) => id === asked) : calendarYears(all, holidays, today())[0]
  const own = year ? holidaysOf(holidays, year) : []
  if (!year || !own.length) return new Response('There are no holidays for this year yet.', { status: 404 })
  const [school, { palette }] = await Promise.all([getSiteInfo(), getSchoolColors()])
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<CalendarPdf year={year} holidays={own} school={school} logo={logo} colors={makeTheme(palette).light} />, `Holiday calendar ${year.name}`, true)
}
