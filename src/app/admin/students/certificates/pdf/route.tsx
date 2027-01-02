import type { NextRequest } from 'next/server'
import { getCertificates } from '../data'
import { printCertificates } from '../print'

/** All certificates made in one go, one on each page. */
export async function GET(request: NextRequest) {
  return printCertificates(await getCertificates('batch', request.nextUrl.searchParams.get('batch') ?? ''), 'certificates', request.nextUrl.searchParams.get('signatures') !== 'off')
}
