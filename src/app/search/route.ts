import type { NextRequest } from 'next/server'
import { SHORTEST } from '@/lib/quick-search'
import { getSession } from '@/lib/session'
import { findAnything } from './data'

/** What the search box at the top of the screen asks for while someone types. */
export async function GET(request: NextRequest) {
  const session = await getSession()
  const admin = session?.role === 'super_admin'
  if (!session || session.mustChangePassword || !(admin || session.role === 'accountant')) return new Response('Not allowed', { status: 403 })
  const text = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 100)
  return Response.json(text.length < SHORTEST ? [] : await findAnything(text, admin), { headers: { 'cache-control': 'private, no-store' } })
}
