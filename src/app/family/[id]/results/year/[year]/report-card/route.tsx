import { YearPdf } from '@/app/exams/year/year-pdf'
import { getChildYear } from '@/app/family/data'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'

/** The same card as the school prints. The database returns only published years of the family's own children. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params
  const result = await getChildYear(year, id)
  if (!result) return new Response('Not found', { status: 404 })
  const { student, section, exams, subjects } = result
  const school = await getSiteInfo()
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<YearPdf year={result.year} settings={result} section={section} results={{ exams, subjects, students: [student] }} school={school} logo={logo} />, `Year report card ${result.year} ${student.full_name}`)
}
