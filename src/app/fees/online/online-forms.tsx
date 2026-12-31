'use client'
import { useRef, useState } from 'react'
import { CopyButton } from '@/components/copy-button'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { openCheckout } from '@/lib/checkout'
import { money } from '@/lib/fees'
import { useAction } from '@/lib/use-action'
import { finishTest, giveBack, newWebhookSecret, saveKeys, setOnlinePayments, startTest } from './actions'

export function OnlineSwitch({ enabled, ready }: { enabled: boolean; ready: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-6">
        <div>
          <Label htmlFor="online" className="text-xl font-bold">Parents can pay online</Label>
          <p id="online-hint" className="mt-1 text-muted-foreground">{ready ? 'The pay button appears on the Fees page of every parent.' : 'Needs the live keys from Razorpay.'}</p>
        </div>
        <Switch id="online" aria-describedby="online-hint" checked={enabled} disabled={pending || !(ready || enabled)} onCheckedChange={(next) => run(() => setOnlinePayments(next))} />
      </div>
      <Message message={message} />
    </div>
  )
}

export function KeysForm({ keyId }: { keyId: string | null }) {
  const { message, pending, run } = useAction()
  const form = useRef<HTMLFormElement>(null)
  return (
    <form ref={form} className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveKeys(data), () => form.current?.reset())
    }}>
      <Field id="key_id" label="Key ID"><Input id="key_id" name="key_id" key={keyId} defaultValue={keyId ?? ''} placeholder="rzp_live_…" autoComplete="off" autoCapitalize="none" spellCheck={false} required /></Field>
      <Field id="key_secret" label="Key secret" hint="Stored encrypted and never shown again.">
        <Input id="key_secret" name="key_secret" type="password" autoComplete="off" aria-describedby="key_secret-hint" placeholder={keyId ? 'Saved. Paste a new one to replace it' : undefined} required />
      </Field>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Checking with Razorpay…' : 'Save keys'}</Button>
    </form>
  )
}

export function TestPayment() {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-3">
      <Button variant="outline" disabled={pending} onClick={() => run(async () => {
        const { checkout, error } = await startTest()
        if (!checkout) return { error }
        const answer = await openCheckout(checkout, 'Test payment').catch(() => undefined)
        if (answer === undefined) return { error: 'The payment window did not load. Check the internet connection of this device.' }
        return answer ? finishTest(checkout.order, answer) : { error: 'The payment window was closed before the test was finished.' }
      })}>{pending ? 'Testing…' : 'Make a test payment of ₹1'}</Button>
      <Message message={message} />
    </div>
  )
}

export function WebhookSecret({ address, saved }: { address: string; saved: boolean }) {
  const { message, pending, run } = useAction()
  const [secret, setSecret] = useState<string | null>(null)
  return (
    <div className="space-y-3">
      <p className="break-all"><strong>Address</strong> {address}</p>
      <CopyButton text={address} label="Copy address" />
      {secret && (
        <div className="space-y-3 border-l-4 border-wait bg-card px-4 py-3">
          <p>Copy this secret into Razorpay now. It is not shown again.</p>
          <p data-testid="webhook-secret" className="font-semibold break-all">{secret}</p>
          <CopyButton text={secret} label="Copy secret" />
        </div>
      )}
      <Message message={message?.failed ? message : null} />
      <div>
        <Button variant="outline" disabled={pending} onClick={() => {
          if (saved && !window.confirm('Make a new secret? The one in Razorpay stops working until you replace it there.')) return
          run(async () => {
            const { secret, ...outcome } = await newWebhookSecret()
            if (secret) setSecret(secret)
            return outcome
          })
        }}>{saved ? 'Make a new secret' : 'Make the secret'}</Button>
      </div>
    </div>
  )
}

export function GiveBack({ id, amount, name }: { id: string; amount: number; name: string }) {
  const { message, pending, run } = useAction()
  return (
    <div className="space-y-2">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => {
        if (window.confirm(`Give ${money(amount)} back for ${name}? It goes to the account it was paid from. This cannot be undone.`)) run(() => giveBack(id))
      }}>{pending ? 'Asking Razorpay…' : `Give back ${money(amount)}`}</Button>
      <Message message={message} />
    </div>
  )
}
