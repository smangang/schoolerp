'use client'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

export function CopyButton({ text, label = 'Copy link', className }: { text: string; label?: string; className?: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)

  async function copy() {
    setResult((await copyText(text)) ? 'copied' : 'failed')
    setTimeout(() => setResult(null), 2500)
  }

  return (
    <Button variant="outline" size="sm" type="button" className={className} onClick={copy} aria-live="polite">
      {result === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
      {result === 'copied' ? 'Copied' : result === 'failed' ? 'Copy it by hand' : label}
    </Button>
  )
}

async function copyText(text: string): Promise<boolean> {
  // Browsers offer the clipboard API only on https and localhost, not on http://192.168.x.x.
  if (navigator.clipboard) {
    return navigator.clipboard.writeText(text).then(() => true, () => false)
  }
  const field = document.createElement('textarea')
  field.value = text
  field.style.position = 'fixed'
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  return copied
}
