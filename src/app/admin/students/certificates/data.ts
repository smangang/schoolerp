import 'server-only'
import type { CertificateDetails, CertificateType } from '@/lib/certificates'
import { isUuid } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'

export interface Certificate {
  id: string
  student_id: string
  type: CertificateType
  serial_no: string
  issued_date: string
  details: CertificateDetails
  cancelled_at: string | null
  cancel_reason: string | null
  issuer: { full_name: string } | null
}

export async function getCertificate(id: string): Promise<Certificate | null> {
  if (!isUuid(id)) return null
  const { data, error } = await (await createClient()).from('certificates')
    .select('id, student_id, type, serial_no, issued_date, details, cancelled_at, cancel_reason, issuer:profiles!certificates_issued_by_fkey(full_name)').eq('id', id).maybeSingle<Certificate>()
  if (error) throw new Error(`Reading a certificate failed: ${error.message}`)
  return data
}
