'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { requestBackup } from './actions'

export function BackupButton({ running, waitingSince }: { running: boolean; waitingSince: string | null }) {
  const router = useRouter()
  const { message, pending, run } = useAction()
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      // The service looks for work every few seconds, so a minute of waiting means it is not there.
      setStuck(waitingSince !== null && Date.now() - Date.parse(waitingSince) > 60_000)
      router.refresh()
    }, 3000)
    return () => clearInterval(timer)
  }, [running, waitingSince, router])

  return (
    <div className="space-y-3">
      <Button disabled={pending || running} onClick={() => run(requestBackup)}>{pending || running ? 'Backing up…' : 'Back up now'}</Button>
      <p role="status" className="empty:hidden text-destructive">
        {message?.failed ? message.text : running && stuck ? 'The backup service is not answering. Run start-school-server.bat on the server PC.' : null}
      </p>
    </div>
  )
}
