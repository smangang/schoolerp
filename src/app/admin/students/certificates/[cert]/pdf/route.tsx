import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { getCertificate } from '../../data'
import { CertificatePdf } from './certificate-pdf'

/** The middleware lets only the office in, and row-level security decides the rest. */
export async function GET(_: Request, { params }: { params: Promise<{ cert: string }> }) {
  const [certificate, school] = await Promise.all([getCertificate((await params).cert), getSiteInfo()])
  if (!certificate) return new Response('Not found', { status: 404 })
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<CertificatePdf certificate={certificate} school={school} logo={logo} />, certificate.serial_no)
}
