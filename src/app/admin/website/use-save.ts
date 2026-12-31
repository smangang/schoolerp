'use client'
import { useState, useTransition } from 'react'
import type { SaveResult } from './actions'

/** Runs a save and keeps what was typed if it fails. A successful save moves to another page. */
export function useSave() {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const run = (action: () => Promise<SaveResult>) => {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (result?.error) setError(result.error)
    })
  }
  return { error, pending, run }
}
