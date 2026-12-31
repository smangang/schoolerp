'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CopyButton } from '@/components/copy-button'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useAction } from '@/lib/use-action'
import { replaceRecoveryKey, retryUpload, saveAccess, saveRecoveryKey, setCloudBackup, showRecoveryKey } from './cloud-actions'

export function CloudSwitch({ enabled, ready }: { enabled: boolean; ready: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-6">
        <div>
          <Label htmlFor="cloud" className="text-xl font-bold">Save a copy in the cloud</Label>
          <p id="cloud-hint" className="mt-1 text-muted-foreground">{ready || enabled ? 'Every backup is locked on this PC and then sent to Cloudflare R2.' : 'Needs the access to Cloudflare R2 and the recovery key.'}</p>
        </div>
        <Switch id="cloud" aria-describedby="cloud-hint" checked={enabled} disabled={pending || !(ready || enabled)} onCheckedChange={(next) => {
          if (next && !window.confirm('Is the recovery key written down and kept outside the school? Without it nobody can open these backups if this PC is lost.')) return
          run(() => setCloudBackup(next))
        }} />
      </div>
      <Message message={message} />
    </div>
  )
}

/** Keeps the page up to date while a copy is on its way or expected. */
export function Refresh() {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 5000)
    return () => clearInterval(timer)
  }, [router])
  return null
}

export function RetryButton() {
  const { message, pending, run } = useAction()
  return <div className="space-y-3"><Button variant="outline" size="sm" disabled={pending} onClick={() => run(retryUpload)}>Try again now</Button><Message message={message} /></div>
}

export function AccessForm({ account, bucket, keyId }: { account: string | null; bucket: string | null; keyId: string | null }) {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  const typed = { autoComplete: 'off', autoCapitalize: 'none', spellCheck: false, required: true } as const
  return (
    <form ref={form} className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveAccess(data), () => form.current?.reset())
    }}>
      <Field id="account" label="Account ID or S3 address"><Input id="account" name="account" key={account} defaultValue={account ?? ''} {...typed} /></Field>
      <Field id="bucket" label="Bucket name"><Input id="bucket" name="bucket" key={bucket} defaultValue={bucket ?? ''} placeholder="school-backups" {...typed} /></Field>
      <Field id="key_id" label="Access Key ID"><Input id="key_id" name="key_id" key={keyId} defaultValue={keyId ?? ''} {...typed} /></Field>
      <Field id="secret" label="Secret Access Key" hint="Stored encrypted and never shown again.">
        <Input id="secret" name="secret" type="password" autoComplete="off" aria-describedby="secret-hint" placeholder={keyId ? 'Saved. Paste a new one to replace it' : undefined} required />
      </Field>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Checking with Cloudflare…' : 'Save access'}</Button>
    </form>
  )
}

export function RecoveryKey() {
  const { message, pending, run } = useAction()
  const [key, setKey] = useState<string | null>(null)
  if (key) {
    return (
      <div className="space-y-3 border-l-4 border-wait bg-card px-4 py-3">
        <p>Write this down by hand or print it, and keep it outside the school with someone you trust.</p>
        <p data-testid="recovery-key" className="text-lg font-bold">{key}</p>
        <div className="flex gap-3"><CopyButton text={key} label="Copy key" /><Button type="button" variant="outline" size="sm" onClick={() => setKey(null)}>Hide</Button></div>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <Button variant="outline" disabled={pending} onClick={() => run(async () => {
        const { key, ...outcome } = await showRecoveryKey()
        if (key) setKey(key)
        return outcome
      })}>Show the recovery key</Button>
      <Message message={message?.failed ? message : null} />
    </div>
  )
}

export function RecoveryKeyForm() {
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveRecoveryKey(data))
    }}>
      <Field id="recovery_key" label="Recovery key from the paper"><Input id="recovery_key" name="recovery_key" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" required /></Field>
      <Message message={message} />
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Checking…' : 'Save key'}</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => {
          if (window.confirm('Make a new key? The backups that are already in the bucket cannot be opened with it. Do this only if the paper is lost.')) run(replaceRecoveryKey)
        }}>The paper is lost</Button>
      </div>
    </form>
  )
}
