import { isSigned } from '@/lib/signature'
import { createServiceClient } from '@/lib/supabase/server'
import { readReports } from '@/lib/whatsapp'
import { getWhatsAppKeys, verifyToken } from '@/lib/whatsapp-sender'

/** Meta asks this once, when the address is saved in its dashboard. */
export function GET(request: Request) {
  const query = new URL(request.url).searchParams
  if (query.get('hub.mode') !== 'subscribe' || query.get('hub.verify_token') !== verifyToken()) return new Response(null, { status: 403 })
  return new Response(query.get('hub.challenge') ?? '', { headers: { 'content-type': 'text/plain', 'x-content-type-options': 'nosniff' } })
}

/** Meta reports here whether messages were delivered and read. */
export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 4_000_000) return new Response(null, { status: 413 })
  const body = await request.text()
  const keys = await getWhatsAppKeys()
  if (!keys?.appSecret || !isSigned(body, request.headers.get('x-hub-signature-256')?.replace(/^sha256=/, ''), keys.appSecret)) return new Response(null, { status: 401 })
  const reports = readReports(body)
  if (reports.length) {
    const { error } = await createServiceClient().rpc('note_whatsapp', { reports })
    if (error) {
      console.error('Recording WhatsApp reports failed:', error.message)
      // Meta sends it again later.
      return new Response(null, { status: 500 })
    }
  }
  return new Response(null, { status: 200 })
}
