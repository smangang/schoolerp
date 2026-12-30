'use server'
import { getGatewayState, restartTunnel, syncTunnel, type GatewayState, type TunnelMode } from '@/lib/gateway'
import { sealSecret } from '@/lib/secret-box'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { parseDomain, parseTunnelToken } from '@/lib/tunnel-input'

export interface ActionResult {
  error?: string
  state?: GatewayState
}

async function save(changes: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient()
  // Row-level security lets only a super admin match the row.
  const { data, error } = await supabase.from('system_settings').update(changes).not('id', 'is', null).select('id')
  if (error || !data.length) {
    if (error) console.error('Saving gateway settings failed:', error.message)
    return { error: 'The change was not saved. Sign in again and retry.' }
  }
  await syncTunnel()
  return { state: (await getGatewayState()) ?? undefined }
}

export async function setInternetAccess(enabled: boolean): Promise<ActionResult> {
  return save({ online_access_enabled: enabled === true })
}

export async function saveDomainMode(input: { mode: TunnelMode; domain: string; token: string }): Promise<ActionResult> {
  if (input.mode === 'QUICK_TUNNEL') return save({ tunnel_mode: 'QUICK_TUNNEL' })

  const domain = parseDomain(input.domain)
  if (!domain) return { error: 'Enter a full domain, such as portal.yourschool.edu.in.' }
  const changes: Record<string, unknown> = { tunnel_mode: 'NAMED_TUNNEL', custom_domain: domain }

  if (input.token.trim()) {
    const token = parseTunnelToken(input.token)
    if (!token) return { error: 'That is not a Cloudflare tunnel token. Copy the whole token, which starts with eyJ.' }
    changes.cloudflare_tunnel_token = sealSecret(token)
  } else if (!(await getGatewayState())?.has_tunnel_token) {
    return { error: 'Paste the tunnel token from Cloudflare.' }
  }
  return save(changes)
}

export async function restart(): Promise<ActionResult> {
  if ((await getSession())?.role !== 'super_admin') return { error: 'Sign in again and retry.' }
  if (!(await restartTunnel())) return { error: 'The tunnel service is not running. Run start-school-server.bat on the server PC.' }
  return {}
}
