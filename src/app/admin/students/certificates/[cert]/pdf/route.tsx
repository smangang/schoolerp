import type { NextRequest } from 'next/server'
import { getCertificate } from '../../data'
import { printCertificates } from '../../print'

/** The middleware lets only the office in, and row-level security decides the rest. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ cert: string }> }) {
  const certificate = await getCertificate((await params).cert)
  return printCertificates(certificate ? [certificate] : [], certificate?.serial_no ?? '', request.nextUrl.searchParams.get('signatures') !== 'off')
}
