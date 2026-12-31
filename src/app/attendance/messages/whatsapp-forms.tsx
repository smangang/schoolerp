'use client'
import { useRef } from 'react'
import { CopyButton } from '@/components/copy-button'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useAction } from '@/lib/use-action'
import type { MessageKind } from '@/lib/whatsapp'
import { checkTemplate, saveAccess, saveAppSecret, sendTest, setStudentMessages, setWhatsApp } from './actions'

export function WhatsAppSwitch({ enabled, ready }: { enabled: boolean; ready: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-6">
        <div>
          <Label htmlFor="whatsapp" className="text-xl font-bold">Message parents of absent students</Label>
          <p id="whatsapp-hint" className="mt-1 text-muted-foreground">{ready ? 'Goes out 10 minutes after the register is saved, between 7 am and 8 pm.' : 'Needs the WhatsApp access and the approved wording below.'}</p>
        </div>
        <Switch id="whatsapp" aria-describedby="whatsapp-hint" checked={enabled} disabled={pending || !(ready || enabled)} onCheckedChange={(next) => {
          if (!next || window.confirm('Have the parents agreed to get WhatsApp messages from the school? Meta asks for this. Each message costs the school money.')) run(() => setWhatsApp(next))
        }} />
      </div>
      <Message message={message} />
    </div>
  )
}

export function AccessForm({ phoneId, accountId, saved }: { phoneId: string | null; accountId: string | null; saved: boolean }) {
  const { message, pending, run } = useAction()
  const token = useRef<HTMLInputElement>(null)
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveAccess(data), () => { if (token.current) token.current.value = '' })
    }}>
      <Field id="phone_id" label="Phone number ID"><Input id="phone_id" name="phone_id" defaultValue={phoneId ?? ''} inputMode="numeric" autoComplete="off" required /></Field>
      <Field id="account_id" label="WhatsApp Business account ID"><Input id="account_id" name="account_id" defaultValue={accountId ?? ''} inputMode="numeric" autoComplete="off" required /></Field>
      <Field id="token" label="Access token" hint="Stored encrypted and never shown again.">
        <Input ref={token} id="token" name="token" type="password" autoComplete="off" aria-describedby="token-hint" placeholder={saved ? 'Saved. Paste a new one to replace it' : undefined} required={!saved} />
      </Field>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Checking with Meta…' : 'Save access'}</Button>
    </form>
  )
}

export function TemplateCheck({ kind, status }: { kind: MessageKind; status: string | null }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <Message message={message} />
      <Button variant="outline" disabled={pending} onClick={() => run(() => checkTemplate(kind))}>{pending ? 'Asking Meta…' : status ? 'Check the approval' : 'Send to Meta for approval'}</Button>
    </div>
  )
}

export function TestMessage({ kind }: { kind: MessageKind }) {
  const id = `mobile-${kind}`
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => sendTest(kind, data))
    }}>
      <Field id={id} label="Send a test to your own mobile"><Input id={id} name="mobile" type="tel" autoComplete="tel" required /></Field>
      <Message message={message} />
      <Button variant="outline" disabled={pending}>{pending ? 'Sending…' : 'Send test'}</Button>
    </form>
  )
}

export function ReportSettings({ address, verify, saved }: { address: string; verify: string; saved: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const form = event.currentTarget
      run(() => saveAppSecret(new FormData(form)), () => form.reset())
    }}>
      <Field id="app_secret" label="App secret" hint="Save this first. Stored encrypted and never shown again.">
        <Input id="app_secret" name="app_secret" type="password" autoComplete="off" aria-describedby="app_secret-hint" placeholder={saved ? 'Saved. Paste a new one to replace it' : undefined} required />
      </Field>
      <Message message={message} />
      <Button variant="outline" disabled={pending}>Save app secret</Button>
      <p className="break-all"><strong>Callback URL</strong> {address}</p>
      <CopyButton text={address} label="Copy URL" />
      <p className="break-all"><strong>Verify token</strong> {verify}</p>
      <CopyButton text={verify} label="Copy token" />
    </form>
  )
}

export function StudentSwitch({ student, on }: { student: string; on: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-6">
        <Label htmlFor="student-whatsapp">Send WhatsApp messages to the parent</Label>
        <Switch id="student-whatsapp" checked={on} disabled={pending} onCheckedChange={(next) => run(() => setStudentMessages(student, next))} />
      </div>
      <Message message={message} />
    </div>
  )
}
