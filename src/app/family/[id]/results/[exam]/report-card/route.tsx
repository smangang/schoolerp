import { getExam } from '@/app/exams/data'
import { ReportsPdf } from '@/app/exams/[exam]/section/[section]/report-cards/reports-pdf'
import { isUuid } from '@/lib/admission-form'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { getChildResult } from '../../../../data'

/** The same report card as the school prints. The database returns only published results of the parent's own children. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; exam: string }> }) {
  const { id, exam: examId } = await params
  const exam = isUuid(id) ? await getExam(examId) : null
  const result = exam && (await getChildResult(exam.id, id))
  if (!result) return new Response('Not found', { status: 404 })
  const school = await getSiteInfo()
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<ReportsPdf exam={exam} section={result.section} papers={result.papers} students={[result.student]} school={school} logo={logo} />, `Report card ${exam.name} ${result.student.full_name}`)
}
