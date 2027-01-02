import 'server-only'
import { pdfResponse, readPhotos } from '@/lib/pdf'
import { CertificatesPdf, readShared } from './certificate-pdf'
import { readSignatures } from '@/lib/certificate-signatures'
import type { Certificate } from './data'

export async function printCertificates(all: Certificate[], name: string, signed = true) {
  // A cancelled certificate carries nobody's signature.
  const certificates = all.map((row) => ({ ...row, signatures: signed && !row.cancelled_at ? readSignatures(row.signatures) : null }))
  if (!certificates.length) return new Response('Not found', { status: 404 })
  const [shared, rows] = await Promise.all([
    readShared(certificates.map(({ design }) => design), certificates.map(({ signatures }) => signatures)),
    readPhotos(certificates.map((row) => ({ ...row, photo_path: row.design.photo ? (row.student?.photo_path ?? null) : null }))),
  ])
  return pdfResponse(<CertificatesPdf sheets={rows.map((row) => ({ ...row, cancelled: Boolean(row.cancelled_at) }))} shared={shared} />, name)
}
