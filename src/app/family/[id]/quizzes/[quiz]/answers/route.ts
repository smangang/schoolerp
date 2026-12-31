import { isUuid } from '@/lib/admission-form'
import { readSent } from '@/lib/quizzes'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'

/** 409: these answers will never be accepted, so the phone can forget them. */
const never = (error: string) => Response.json({ error }, { status: 409 })

/**
 * Takes the answers of a finished quiz. Not a server action, because a page that was open without a connection
 * may come from an older version of the portal, whose actions no longer exist.
 */
export async function POST(request: Request, { params }: { params: Promise<{ quiz: string }> }) {
  const session = await getSession()
  if (session?.role !== 'student' || session.mustChangePassword) return new Response('Sign in', { status: 401 })
  const { quiz } = await params
  const sent = request.headers.get('content-type') === 'application/json' ? readSent(await request.json().catch(() => null)) : null
  if (!sent || !isUuid(sent.attempt) || !isUuid(quiz)) return never('These answers could not be read. Answer the quiz again.')
  const { error } = await (await createClient()).rpc('finish_quiz', { attempt: sent.attempt, target_quiz: quiz, quiz_version: sent.version, chosen: sent.answers })
  if (!error) return Response.json({})
  if (error.code === 'P0002') return never('The teacher has closed this quiz, so your answers were not counted.')
  if (error.code === 'QZ001' || error.code === '23514') return never('The teacher changed this quiz while you were answering. Here is the new one.')
  if (error.code === 'QZ002') return never('You have tried this quiz 20 times, so this try was not counted.')
  console.error('Marking a quiz failed:', error.message)
  return new Response('Failed', { status: 500 })
}
