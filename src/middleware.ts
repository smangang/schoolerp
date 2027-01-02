import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { localOnlyPage } from '@/lib/local-only-page'
import { isExternalRequest } from '@/lib/network'
import { AUTH_COOKIE } from '@/lib/supabase/cookie'

// No matcher: the internet switch has to cover every path, including /supabase
// and static files.
export const config = { runtime: 'nodejs' }

/** Which role each area needs, most specific first. Row-level security enforces the same in the database. */
const AREAS: Record<string, string[]> = {
  '/today': ['super_admin', 'accountant', 'hr', 'teacher'],
  '/staff': ['super_admin', 'hr'],
  '/payroll': ['super_admin', 'hr'],
  '/payslips': ['super_admin', 'accountant', 'hr', 'teacher'],
  '/reports': ['super_admin', 'accountant'],
  '/search': ['super_admin', 'accountant'],
  '/messages': ['super_admin', 'accountant'],
  '/admin/admissions': ['super_admin', 'accountant'],
  '/admin/students': ['super_admin', 'accountant'],
  '/admin': ['super_admin'],
  '/fees': ['super_admin', 'accountant'],
  '/attendance': ['super_admin', 'accountant', 'teacher'],
  '/holidays': ['super_admin', 'accountant', 'hr', 'teacher'],
  '/homework': ['super_admin', 'teacher'],
  '/quizzes': ['super_admin', 'teacher'],
  '/remarks': ['super_admin', 'teacher'],
  '/meetings': ['super_admin', 'teacher'],
  '/exams': ['super_admin', 'accountant', 'teacher'],
  '/leave': ['super_admin', 'accountant', 'hr', 'teacher'],
  '/timetable': ['super_admin', 'accountant', 'teacher'],
  '/family': ['parent', 'student'],
}

const CACHE_MS = 1000
let cached = { at: 0, open: false, schoolName: 'The school' }

/** Whether internet visitors are allowed in. Any doubt means no. */
async function gateway() {
  if (Date.now() - cached.at < CACHE_MS) return cached
  try {
    const key = process.env.SUPABASE_ANON_KEY!
    const response = await fetch(`${process.env.INTERNAL_SUPABASE_URL}/rest/v1/rpc/gateway_state`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`Gateway state: ${response.status}`)
    const [state] = await response.json()
    cached = { at: Date.now(), open: state.online_access_enabled === true, schoolName: state.school_name }
  } catch (error) {
    console.error('Keeping the portal closed to the internet:', error)
    cached = { ...cached, at: Date.now(), open: false }
  }
  return cached
}

function refuse(request: NextRequest, schoolName: string) {
  const headers = { 'cache-control': 'no-store', 'retry-after': '600' }
  if (/^\/(supabase|api)\//.test(request.nextUrl.pathname)) {
    return NextResponse.json({ error: 'School Portal is in Local-Only Mode' }, { status: 503, headers })
  }
  return new NextResponse(localOnlyPage(schoolName), {
    status: 503,
    headers: { ...headers, 'content-type': 'text/html; charset=utf-8' },
  })
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isExternalRequest(request.headers)) {
    const { open, schoolName } = await gateway()
    if (!open) return refuse(request, schoolName)
    // The first account is created on the school network only.
    if (pathname.startsWith('/setup')) return new NextResponse('Not found', { status: 404 })
  }

  if (/^\/(supabase|_next|fonts|api\/health)(\/|$)/.test(pathname)) return NextResponse.next()

  const area = Object.keys(AREAS).find((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  const hasSession = request.cookies.getAll().some(({ name }) => name.startsWith(AUTH_COOKIE))
  if (!hasSession) return area ? redirect(request, '/login') : NextResponse.next()

  // Renews the session cookie when it is close to expiring.
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.INTERNAL_SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    cookieOptions: { name: AUTH_COOKIE, secure: request.headers.get('x-forwarded-proto') === 'https' },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (all) => {
        for (const { name, value } of all) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of all) response.cookies.set(name, value, options)
      },
    },
  })
  const { data } = await supabase.auth.getUser()
  if (!area) return response

  if (!data.user) return redirect(request, '/login', response)
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', data.user.id)
    .maybeSingle()
  const allowed = profile?.is_active && AREAS[area].includes(profile.role)
  return allowed ? response : redirect(request, '/portal', response)
}

function redirect(request: NextRequest, path: string, from?: NextResponse) {
  const url = request.nextUrl.clone()
  url.pathname = path
  url.search = ''
  const response = NextResponse.redirect(url)
  for (const cookie of from?.cookies.getAll() ?? []) response.cookies.set(cookie)
  return response
}
