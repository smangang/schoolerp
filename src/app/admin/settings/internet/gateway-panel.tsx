'use client'
import { Check, Copy, Globe, House, RefreshCw } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import type { GatewayState, TunnelMode, TunnelStatus } from '@/lib/gateway'
import { cn } from '@/lib/utils'
import { restart, saveDomainMode, setInternetAccess, type ActionResult } from './actions'

const STATUS: Record<TunnelStatus, { label: string; detail: string; tone: string; dot: string }> = {
  ONLINE: { label: 'Online', detail: 'Anyone with the address can open the portal.', tone: 'text-open', dot: 'bg-open' },
  STARTING: { label: 'Connecting', detail: 'Getting an address from Cloudflare. This takes about 10 seconds.', tone: 'text-wait', dot: 'bg-wait animate-pulse' },
  OFFLINE: { label: 'No internet', detail: 'The school network still works.', tone: 'text-wait', dot: 'bg-wait' },
  PAUSED_BY_ADMIN: { label: 'Local-only (admin paused)', detail: 'Only devices on the school network can open the portal.', tone: 'text-closed', dot: 'bg-closed' },
}

export function GatewayPanel({ initial, viaInternet }: { initial: GatewayState; viaInternet: boolean }) {
  const [state, setState] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // Discards a poll that started before the latest change was saved.
  const generation = useRef(0)

  const run = useCallback((action: () => Promise<ActionResult>, onDone?: () => void) => {
    generation.current += 1
    setError(null)
    startTransition(async () => {
      try {
        const result = await action()
        generation.current += 1
        if (result.state) setState(result.state)
        if (result.error) setError(result.error)
        else onDone?.()
      } catch {
        setError('The school server did not answer. Check the connection and try again.')
      }
    })
  }, [])

  const interval = state.tunnel_status === 'STARTING' ? 1500 : 4000
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return
      const started = generation.current
      const response = await fetch('/api/gateway').catch(() => null)
      if (response?.status === 403) return window.location.assign('/login')
      if (response?.ok && started === generation.current) {
        const next = await response.json()
        if (started === generation.current) setState(next)
      }
    }, interval)
    return () => clearInterval(timer)
  }, [interval])

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-5 text-3xl font-bold">Internet gateway</h1>
      <StatusHeader state={state} />

      {!state.controller_running && (
        <p role="alert" className="mt-4 border-l-4 border-closed bg-card px-4 py-3">
          The tunnel service is not running, so this status may be out of date. Run start-school-server.bat on the
          server PC.
        </p>
      )}
      {error && <p role="alert" className="mt-4 border-l-4 border-closed bg-card px-4 py-3 text-destructive">{error}</p>}

      <div className="mt-10 grid gap-x-14 gap-y-10 md:grid-cols-[1fr_17rem]">
        <div className="space-y-10">
          <MasterSwitch
            enabled={state.online_access_enabled}
            pending={pending}
            viaInternet={viaInternet}
            onChange={(enabled) => run(() => setInternetAccess(enabled))}
          />
          <DomainMode
            key={`${state.tunnel_mode} ${state.custom_domain} ${state.has_tunnel_token}`}
            state={state}
            pending={pending}
            viaInternet={viaInternet}
            onSave={(input, done) => run(() => saveDomainMode(input), done)}
            onRestart={() => run(restart)}
          />
        </div>
        <ShareCode state={state} />
      </div>
    </main>
  )
}

function StatusHeader({ state }: { state: GatewayState }) {
  const status = STATUS[state.tunnel_status]
  const open = state.tunnel_status === 'ONLINE'
  return (
    <section aria-label="Gateway status" className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-5 sm:px-7">
        <div role="status">
          <p className={cn('flex items-center gap-3 text-2xl font-bold [font-stretch:112%]', status.tone)}>
            <span aria-hidden className={cn('size-3.5 rounded-full', status.dot)} />
            {status.label}
          </p>
          <p className="mt-1 text-muted-foreground">{state.tunnel_error ?? status.detail}</p>
        </div>
        {open && state.active_public_url && (
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <a href={state.active_public_url} target="_blank" rel="noreferrer" className="min-w-0 font-semibold break-all text-primary underline underline-offset-4">
              {state.active_public_url.replace('https://', '')}
            </a>
            <CopyButton text={state.active_public_url} />
          </div>
        )}
      </div>
      <GateDiagram status={state.tunnel_status} />
    </section>
  )
}

/** The route from the school network to the internet, with the gate between them. */
function GateDiagram({ status }: { status: TunnelStatus }) {
  const open = status === 'ONLINE'
  const line = open ? 'border-solid border-open' : 'border-dashed border-input'
  return (
    <div aria-hidden className="flex items-center gap-3 border-t bg-muted/60 px-5 py-5 sm:px-7">
      <Place icon={<House />} name="School network" note="Always open" active />
      <div className="h-0 flex-1 border-t-3 border-solid border-open" />
      <div className="relative h-12 w-16 shrink-0 sm:w-20">
        <div className="absolute inset-y-0 left-0 w-1.5 rounded-sm bg-primary" />
        <div className="absolute inset-y-0 right-0 w-1.5 rounded-sm bg-primary" />
        <div className={cn('absolute inset-x-0 top-1/2 h-0 border-t-3', open ? 'border-open' : 'border-transparent')} />
        {/* Two leaves that swing back onto their posts when the gate opens. */}
        {(['left', 'right'] as const).map((side) => (
          <div
            key={side}
            className={cn(
              'absolute inset-y-1.5 w-[calc(50%-0.4rem)] border-2 border-primary bg-[repeating-linear-gradient(90deg,var(--primary)_0_2px,transparent_2px_8px)] transition-transform duration-500',
              side === 'left' ? 'left-1.5 origin-left' : 'right-1.5 origin-right',
              open ? 'scale-x-[0.12]' : 'scale-x-100',
            )}
          />
        ))}
      </div>
      <div className={cn('h-0 flex-1 border-t-3', line)} />
      <Place icon={<Globe />} name="Internet" note={open ? 'Open' : 'Closed'} active={open} />
    </div>
  )
}

function Place({ icon, name, note, active }: { icon: React.ReactNode; name: string; note: string; active: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5 text-center text-base leading-tight [&_svg]:size-6">
      <span className={active ? 'text-open' : 'text-muted-foreground'}>{icon}</span>
      <span className="font-semibold">{name}</span>
      <span className="text-muted-foreground">{note}</span>
    </div>
  )
}

function MasterSwitch({ enabled, pending, viaInternet, onChange }: {
  enabled: boolean
  pending: boolean
  viaInternet: boolean
  onChange: (enabled: boolean) => void
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <section>
      <div className="flex items-center justify-between gap-6">
        <div>
          <Label htmlFor="internet-access" className="text-xl font-bold">Internet access</Label>
          <p id="internet-access-hint" className="mt-1 text-muted-foreground">
            {enabled
              ? 'Turn off to block internet visitors at once. The school network is not affected.'
              : 'Turn on so parents and staff can open the portal from outside school.'}
          </p>
        </div>
        <Switch
          id="internet-access"
          aria-describedby="internet-access-hint"
          checked={enabled}
          disabled={pending}
          onCheckedChange={(next) => (viaInternet && !next ? setConfirming(true) : onChange(next))}
        />
      </div>
      {confirming && (
        <div role="alert" className="mt-4 border-l-4 border-closed bg-card px-4 py-3">
          <p>You opened this page over the internet. Turning access off disconnects you too, and it can only be turned on again from the school network.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="destructive" size="sm" onClick={() => { setConfirming(false); onChange(false) }}>Turn off internet access</Button>
            <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>Keep it on</Button>
          </div>
        </div>
      )}
    </section>
  )
}

function DomainMode({ state, pending, viaInternet, onSave, onRestart }: {
  state: GatewayState
  pending: boolean
  viaInternet: boolean
  onSave: (input: { mode: TunnelMode; domain: string; token: string }, done: () => void) => void
  onRestart: () => void
}) {
  const [mode, setMode] = useState<TunnelMode>(state.tunnel_mode)
  const [domain, setDomain] = useState(state.custom_domain ?? '')
  const [token, setToken] = useState('')
  const switching = mode !== state.tunnel_mode
  const edited = mode === 'NAMED_TUNNEL' && (domain !== (state.custom_domain ?? '') || token !== '')

  return (
    <section>
      <h2 className="text-xl font-bold">Web address</h2>
      <form
        className="mt-3 space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          onSave({ mode, domain, token }, () => setToken(''))
        }}
      >
        <RadioGroup value={mode} onValueChange={(value) => setMode(value as TunnelMode)} aria-label="Web address type">
          <ModeOption value="QUICK_TUNNEL" selected={mode === 'QUICK_TUNNEL'} title="Temporary Cloudflare address">
            Free and needs no account. Good for testing. The address changes whenever the server restarts.
          </ModeOption>
          <ModeOption value="NAMED_TUNNEL" selected={mode === 'NAMED_TUNNEL'} title="Your school’s own domain">
            A permanent address such as portal.yourschool.edu.in. Needs a Cloudflare account.
          </ModeOption>
        </RadioGroup>

        {mode === 'NAMED_TUNNEL' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="domain">Domain</Label>
              <Input id="domain" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="portal.yourschool.edu.in" autoCapitalize="none" spellCheck={false} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="token">Cloudflare tunnel token</Label>
              <Input
                id="token"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder={state.has_tunnel_token ? 'Saved. Paste a new one to replace it' : 'Starts with eyJ'}
                autoComplete="off"
                aria-describedby="token-hint"
              />
              <p id="token-hint" className="text-base text-muted-foreground">
                In the Cloudflare dashboard, point this tunnel’s public hostname at the service http://nextjs:3000. The
                token is stored encrypted and is never shown again.
              </p>
            </div>
          </div>
        )}

        {viaInternet && (switching || edited) && (
          <p className="text-wait">You opened this page over the internet. Saving moves the portal to another address and disconnects you.</p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending || !(switching || edited)}>{switching ? 'Save & switch mode' : 'Save changes'}</Button>
          <Button type="button" variant="outline" disabled={pending || !state.online_access_enabled || switching || edited} onClick={onRestart}>
            <RefreshCw aria-hidden />
            {state.tunnel_mode === 'QUICK_TUNNEL' ? 'Get a new address' : 'Restart tunnel'}
          </Button>
        </div>
      </form>
    </section>
  )
}

function ModeOption({ value, selected, title, children }: {
  value: TunnelMode
  selected: boolean
  title: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex gap-3 rounded-lg border bg-card p-4', selected && 'border-primary ring-1 ring-primary')}>
      <RadioGroupItem value={value} id={value} aria-describedby={`${value}-hint`} className="mt-0.5" />
      <div>
        <Label htmlFor={value}>{title}</Label>
        <p id={`${value}-hint`} className="text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

function ShareCode({ state }: { state: GatewayState }) {
  const url = state.tunnel_status === 'ONLINE' ? state.active_public_url : null
  return (
    <section>
      <h2 className="text-xl font-bold">Open on a phone</h2>
      {url ? (
        <>
          <div className="mt-3 rounded-lg border bg-white p-4">
            <QRCodeSVG value={url} title={`QR code for ${url}`} size={240} marginSize={2} className="h-auto w-full" />
          </div>
          <p className="mt-3 text-muted-foreground">Scan with the camera. It works on mobile data, away from school.</p>
        </>
      ) : (
        <p className="mt-3 rounded-lg border border-dashed border-input p-5 text-muted-foreground">
          {state.online_access_enabled
            ? 'The QR code appears here once the portal is online.'
            : 'Turn on internet access to get a QR code.'}
        </p>
      )}
    </section>
  )
}

function CopyButton({ text }: { text: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)

  async function copy() {
    setResult((await copyText(text)) ? 'copied' : 'failed')
    setTimeout(() => setResult(null), 2500)
  }

  return (
    <Button variant="outline" size="sm" onClick={copy} aria-live="polite">
      {result === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
      {result === 'copied' ? 'Copied' : result === 'failed' ? 'Copy it by hand' : 'Copy link'}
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
