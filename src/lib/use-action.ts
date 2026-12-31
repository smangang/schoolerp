'use client'
import { useState, useTransition } from 'react'

export interface ActionOutcome {
  error?: string
  /** What to tell the person when it worked. */
  done?: string
}

/** Runs one server action at a time and keeps its message. */
export function useAction() {
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [pending, startTransition] = useTransition()
  const run = (action: () => Promise<ActionOutcome>, onDone?: () => void) => {
    setMessage(null)
    startTransition(async () => {
      let result: ActionOutcome | undefined
      try {
        result = await action()
      } catch (error) {
        // A redirect arrives as an error that Next.js has to see.
        if (error && typeof error === 'object' && 'digest' in error && String(error.digest).startsWith('NEXT_REDIRECT')) throw error
        result = { error: 'The school server did not answer. Check whether the change was saved, then try again.' }
      }
      const { error, done } = result ?? {}
      // In a transition, so the message appears together with the refreshed page, not before it.
      startTransition(() => {
        setMessage(error ? { text: error, failed: true } : { text: done ?? 'Saved', failed: false })
        if (!error) onDone?.()
      })
    })
  }
  return { message, pending, run }
}
