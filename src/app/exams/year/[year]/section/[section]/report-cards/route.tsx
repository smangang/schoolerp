import { getYearReport, getYearResults, getYearSections } from '@/app/exams/year/data'
import { yearCards } from '@/app/exams/year/year-cards'

/**
 * Year report cards of a section, or of one student with ?student=<id>. The database returns only sections this person may see:
 * before the year is published that is the super admin and the teachers, and the cards say that they are a draft.
 */
export async function GET(request: Request, { params }: { params: Promise<{ year: string; section: string }> }) {
  const { year: id, section: sectionId } = await params
  const only = new URL(request.url).searchParams.get('student')
  const year = await getYearReport(id)
  const section = year?.report && (await getYearSections(id)).find(({ section_id }) => section_id === sectionId)
  if (!year?.report || !section) return new Response('Not found', { status: 404 })
  const results = await getYearResults(id, sectionId)
  const students = results?.students.filter((student) => !only || student.id === only) ?? []
  if (!results || !students.length) return new Response('Not found', { status: 404 })
  return yearCards({ year: year.name, section: section.name, settings: year.report, results: { ...results, students }, name: [year.report.published_at ? 'Year report card' : 'Draft year report card', year.name, only ? students[0].full_name : section.name].join(' ') })
}
