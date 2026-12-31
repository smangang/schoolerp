'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Kept, quizOfKey, readKept } from '@/lib/quizzes'

const RETRY_MS = 15_000
/** Fired on the window when a quiz has been finished and kept. */
export const FINISHED = 'quiz-finished'

/** Finished quizzes this phone still has to send. */
function waiting(student: string): { key: string; quiz: string; kept: Kept }[] {
  try {
    return Object.keys(localStorage).flatMap((key) => {
      const quiz = quizOfKey(key, student)
      const kept = quiz ? readKept(localStorage.getItem(key)) : null
      return quiz && kept?.finished ? [{ key, quiz, kept }] : []
    })
  } catch {
    // Private windows can refuse storage.
    return []
  }
}

type Notice = { text: string; failed?: boolean; href?: string }

/** Sends the answers of finished quizzes, from any screen of the portal, until the school has them. */
export function QuizSender({ student }: { student: string }) {
  const router = useRouter()
  const path = usePathname()
  const here = useRef(path)
  const busy = useRef(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  useEffect(() => { here.current = path }, [path])

  const send = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      for (const { key, quiz, kept } of waiting(student)) {
        const page = `/family/${student}/quizzes/${quiz}`
        const { attempt, version, answers } = kept
        let response: Response
        try {
          response = await fetch(`${page}/answers`, {
            method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ attempt, version, answers }), signal: AbortSignal.timeout(RETRY_MS),
          })
        } catch {
          setNotice({ text: `No connection to the school. Your answers for “${kept.title}” are kept on this device and sent when the connection is back.` })
          return
        }
        // Being sent to the sign-in page is a redirect, which has no status here.
        if (response.type === 'opaqueredirect' || response.status === 401) {
          setNotice({ text: `Sign in again to send your answers for “${kept.title}”. They are kept on this device.`, href: '/login' })
          return
        }
        if (!response.ok && response.status !== 409) {
          setNotice({ text: `The school server could not take your answers for “${kept.title}” yet. They are kept on this device and sent again in a moment.` })
          return
        }
        localStorage.removeItem(key)
        const open = here.current === page
        if (response.ok) setNotice(open ? null : { text: `Your answers for “${kept.title}” are sent.`, href: page })
        else setNotice({ text: ((await response.json()) as { error: string }).error, failed: true })
        // On the quiz itself, the score takes the place of the questions.
        if (open) router.replace(page)
        router.refresh()
      }
    } finally {
      busy.current = false
    }
  }, [router, student])

  useEffect(() => {
    const start = window.setTimeout(send)
    const again = window.setInterval(send, RETRY_MS)
    window.addEventListener('online', send)
    window.addEventListener(FINISHED, send)
    return () => {
      window.clearTimeout(start)
      window.clearInterval(again)
      window.removeEventListener('online', send)
      window.removeEventListener(FINISHED, send)
    }
  }, [send])

  return (
    <div role="status" className="print:hidden">
      {notice && (
        <p className={`border-b-2 bg-card px-4 py-3 text-center ${notice.failed ? 'border-closed text-destructive' : 'border-signal'}`}>
          {notice.text}{notice.href && <> <Link href={notice.href} onClick={() => setNotice(null)} className="font-semibold text-primary underline underline-offset-4">{notice.href === '/login' ? 'Sign in' : 'See your score'}</Link></>}
        </p>
      )}
    </div>
  )
}
