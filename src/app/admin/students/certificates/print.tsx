import 'server-only'
import { pdfResponse, readPhotos } from '@/lib/pdf'
import { CertificatesPdf, readShared } from './certificate-pdf'
import type { Certificate } from './data'

export async function printCertificates(certificates: Certificate[], name: string) {
  if (!certificates.length) return new Response('Not found', { status: 404 })
  const [shared, rows] = await Promise.all([
    readShared(certificates.map(({ design }) => design)),
    readPhotos(certificates.map((row) => ({ ...row, photo_path: row.design.photo ? (row.student?.photo_path ?? null) : null }))),
  ])
  return pdfResponse(<CertificatesPdf sheets={rows.map((row) => ({ ...row, cancelled: Boolean(row.cancelled_at) }))} shared={shared} />, name)
}
