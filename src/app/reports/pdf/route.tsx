import { formatDate, today } from '@/lib/dates'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { makeTheme } from '@/lib/theme'
import { getSchoolColors } from '@/lib/theme-data'
import { readRequest } from '../files'
import { ReportsPdf } from '../reports-pdf'

export async function GET(request: Request) {
  const asked = await readRequest(request)
  if (asked.refused) return asked.refused
  const [school, { palette }] = await Promise.all([getSiteInfo(), getSchoolColors()])
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<ReportsPdf reports={asked.reports} days={asked.days} made={formatDate(today())} school={school} logo={logo} colors={makeTheme(palette).light} />, asked.name, true)
}
