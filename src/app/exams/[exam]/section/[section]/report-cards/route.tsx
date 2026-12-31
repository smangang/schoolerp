import { getExam, getProgress, getResults } from '@/app/exams/data'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { ReportsPdf } from './reports-pdf'

/** Report cards of a section, or of one student with ?student=<id>. The database returns only sections this person may see. */
export async function GET(request: Request, { params }: { params: Promise<{ exam: string; section: string }> }) {
  const { exam: id, section: sectionId } = await params
  const only = new URL(request.url).searchParams.get('student')
  const exam = await getExam(id)
  const section = exam?.results_published && (await getProgress(id)).find(({ section_id }) => section_id === sectionId)
  if (!exam || !section) return new Response('Not found', { status: 404 })
  const [results, school] = await Promise.all([getResults(id, sectionId), getSiteInfo()])
  const students = results?.students.filter((student) => !only || student.id === only) ?? []
  if (!results || !students.length) return new Response('Not found', { status: 404 })
  const logo = await readImage('school-assets', school.school_logo_path)
  const name = ['Report card', exam.name, only ? students[0].full_name : section.name].join(' ')
  return pdfResponse(<ReportsPdf exam={exam} section={section.name} papers={results.papers} students={students} school={school} logo={logo} />, name)
}
