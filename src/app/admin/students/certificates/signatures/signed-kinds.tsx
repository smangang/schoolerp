'use client'
import { useState } from 'react'
import { Message } from '@/components/message'
import type { CertificateType } from '@/lib/certificates'
import { useAction } from '@/lib/use-action'
import { switchSignatures } from './actions'

export function SignedKinds({ kinds }: { kinds: { type: CertificateType; label: string; on: boolean; note: string }[] }) {
  const { message, pending, run } = useAction()
  // Shows the new state at once, while it is being saved.
  const [wanted, setWanted] = useState<{ type: CertificateType; on: boolean } | null>(null)
  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-lg border bg-card">
        {kinds.map(({ type, label, on, note }) => (
          <li key={type}>
            <label className="flex items-start gap-3 px-4 py-3">
              <input type="checkbox" checked={pending && wanted?.type === type ? wanted.on : on} disabled={pending} onChange={(event) => { const { checked } = event.target; setWanted({ type, on: checked }); run(() => switchSignatures(type, checked)) }} aria-describedby={`${type}-note`} className="mt-1 size-5 shrink-0 accent-primary" />
              <span><span className="block font-semibold">{label}</span><span id={`${type}-note`} className="text-muted-foreground">{note}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <Message message={message} />
    </div>
  )
}
