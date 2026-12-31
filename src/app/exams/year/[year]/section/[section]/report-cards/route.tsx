import { YearPdf } from '@/app/exams/year/year-pdf'
import { getYearReport, getYearResults, getYearSections } from '@/app/exams/year/data'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'

/** Year report cards of a section, or of one student with ?student=<id>. The database returns only sections this person may see. */
export async function GET(request: Request, { params }: { params: Promise<{ year: string; section: string }> }) {
  const { year: id, section: sectionId } = await params
  const only = new URL(request.url).searchParams.get('student')
  const year = await getYearReport(id)
  const section = year?.report?.published_at && (await getYearSections(id)).find(({ section_id }) => section_id === sectionId)
  if (!year?.report || !section) return new Response('Not found', { status: 404 })
  const [results, school] = await Promise.all([getYearResults(id, sectionId), getSiteInfo()])
  const students = results?.students.filter((student) => !only || student.id === only) ?? []
  if (!results || !students.length) return new Response('Not found', { status: 404 })
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<YearPdf year={year.name} settings={year.report} section={section.name} results={{ ...results, students }} school={school} logo={logo} />, ['Year report card', year.name, only ? students[0].full_name : section.name].join(' '))
}
