import { getExam, getPapers, getProgress } from '@/app/exams/data'
import { pdfResponse, readImage, readPhotos } from '@/lib/pdf'
import { getSession } from '@/lib/session'
import { getSiteInfo } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import { AdmitPdf, type AdmitStudent } from './admit-pdf'

/** Admit cards of everyone in a section, for the office. */
export async function GET(_request: Request, { params }: { params: Promise<{ exam: string; section: string }> }) {
  const { exam: id, section: sectionId } = await params
  const [session, exam] = await Promise.all([getSession(), getExam(id)])
  const section = exam && ['super_admin', 'accountant'].includes(session?.role ?? '') && (await getProgress(id)).find(({ section_id }) => section_id === sectionId)
  if (!exam || !section) return new Response('Not found', { status: 404 })
  const [papers, school, { data, error }] = await Promise.all([
    getPapers(id, section.class_id), getSiteInfo(),
    (await createClient()).from('students').select('id, full_name, admission_no, roll_no, guardian_name, photo_path').eq('section_id', sectionId).eq('status', 'Active')
      .order('roll_no').order('full_name').returns<(Omit<AdmitStudent, 'photo'> & { photo_path: string | null })[]>(),
  ])
  if (error) throw new Error(`Reading students failed: ${error.message}`)
  const dated = papers.filter(({ paper_date }) => paper_date)
  if (!dated.length || !data.length) return new Response('Set the dates of the papers first.', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  const [students, logo] = await Promise.all([readPhotos(data), readImage('school-assets', school.school_logo_path)])
  return pdfResponse(<AdmitPdf exam={exam} section={section.name} papers={dated} students={students} school={school} logo={logo} />, `Admit cards ${exam.name} ${section.name}`)
}
