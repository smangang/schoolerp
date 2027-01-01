import { getCertificate } from '../../data'
import { printCertificates } from '../../print'

/** The middleware lets only the office in, and row-level security decides the rest. */
export async function GET(_: Request, { params }: { params: Promise<{ cert: string }> }) {
  const certificate = await getCertificate((await params).cert)
  return printCertificates(certificate ? [certificate] : [], certificate?.serial_no ?? '')
}
