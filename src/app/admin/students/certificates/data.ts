import 'server-only'
import type { CertificateDetails, CertificateType } from '@/lib/certificates'
import { readDesign, type Design } from '@/lib/certificate-design'
import { readSignatures, type Signatures } from '@/lib/certificate-signatures'
import { isUuid } from '@/lib/admission-form'
import { readImage } from '@/lib/pdf'
import { createClient } from '@/lib/supabase/server'
import { getSchoolColors } from '@/lib/theme-data'

export interface Certificate {
  id: string
  student_id: string
  type: CertificateType
  serial_no: string
  issued_date: string
  details: CertificateDetails
  /** As it was when the certificate was made. */
  design: Design
  /** Put in by the database when the certificate was made and the signatures were on. */
  signatures: unknown
  batch: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  issuer: { full_name: string } | null
  student: { photo_path: string | null } | null
}

/** One certificate, or those made together that still count. */
export async function getCertificates(by: 'id' | 'batch', id: string): Promise<Certificate[]> {
  if (!isUuid(id)) return []
  let query = (await createClient()).from('certificates')
    .select('id, student_id, type, serial_no, issued_date, details, design, signatures, batch, cancelled_at, cancel_reason, issuer:profiles!certificates_issued_by_fkey(full_name), student:students(photo_path)').eq(by, id).order('number')
  if (by === 'batch') query = query.is('cancelled_at', null)
  const { data, error } = await query.returns<Certificate[]>()
  if (error) throw new Error(`Reading a certificate failed: ${error.message}`)
  return data.map((row) => ({ ...row, design: readDesign(row.type, row.design) }))
}
export const getCertificate = async (id: string): Promise<Certificate | null> => (await getCertificates('id', id))[0] ?? null

/** The school's colours as certificates use them. */
export async function getCertificateColors(): Promise<{ main: string; accent: string }> {
  const { palette } = await getSchoolColors()
  return { main: palette[0], accent: palette[4] ?? '#f6c637' }
}

/** The signatures for new certificates, and the kinds that get them. */
export async function getSigning(): Promise<{ signatures: Signatures; kinds: CertificateType[] }> {
  const supabase = await createClient()
  const [stored, signed] = await Promise.all([
    supabase.from('signatures').select('title, path, name').order('title').returns<{ title: string; path: string; name: string | null }[]>(),
    supabase.from('signed_kinds').select('type').returns<{ type: CertificateType }[]>(),
  ])
  const error = stored.error ?? signed.error
  if (error) throw new Error(`Reading the signatures failed: ${error.message}`)
  return { signatures: readSignatures(Object.fromEntries(stored.data!.map(({ title, path, name }) => [title, { path, name }]))) ?? {}, kinds: signed.data!.map(({ type }) => type) }
}

/** The pictures themselves, because their store is closed to browsers. */
export async function getSignaturePictures(signatures: Signatures): Promise<Record<string, { src: string; name: string | null }>> {
  const all = await Promise.all(Object.entries(signatures).map(async ([key, { path, name }]) => [key, await readImage('signatures', path), name] as const))
  return Object.fromEntries(all.flatMap(([key, picture, name]) => (picture ? [[key, { src: `data:image/png;base64,${picture.data.toString('base64')}`, name }]] : [])))
}

/** Every kind that has a design of its own. */
export async function getStoredDesigns(): Promise<Partial<Record<CertificateType, Design>>> {
  const { data, error } = await (await createClient()).from('certificate_designs').select('type, design').returns<{ type: CertificateType; design: unknown }[]>()
  if (error) throw new Error(`Reading the certificate designs failed: ${error.message}`)
  return Object.fromEntries(data.map(({ type, design }) => [type, readDesign(type, design)]))
}
