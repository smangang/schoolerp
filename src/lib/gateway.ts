import 'server-only'
import { createClient } from './supabase/server'

export type TunnelMode = 'QUICK_TUNNEL' | 'NAMED_TUNNEL'
export type TunnelStatus = 'ONLINE' | 'OFFLINE' | 'PAUSED_BY_ADMIN' | 'STARTING'

export interface GatewayState {
  online_access_enabled: boolean
  tunnel_mode: TunnelMode
  custom_domain: string | null
  has_tunnel_token: boolean
  active_public_url: string | null
  tunnel_status: TunnelStatus
  tunnel_error: string | null
  controller_running: boolean
}

const COLUMNS =
  'online_access_enabled, tunnel_mode, custom_domain, has_tunnel_token, active_public_url, tunnel_status, tunnel_error'

async function callController(path: string, method = 'POST'): Promise<boolean> {
  try {
    const response = await fetch(`${process.env.TUNNEL_CONTROLLER_URL}${path}`, {
      method,
      headers: { authorization: `Bearer ${process.env.TUNNEL_CONTROLLER_SECRET}` },
      signal: AbortSignal.timeout(1500),
      cache: 'no-store',
    })
    return response.ok
  } catch {
    return false
  }
}

/** Applies saved settings now instead of at the controller's next check. */
export const syncTunnel = () => callController('/sync')
export const restartTunnel = () => callController('/restart')

/** Null unless the signed-in user is a super admin: row-level security hides the row. */
export async function getGatewayState(): Promise<GatewayState | null> {
  const supabase = await createClient()
  const [{ data }, controller_running] = await Promise.all([
    supabase.from('system_settings').select(COLUMNS).maybeSingle<Omit<GatewayState, 'controller_running'>>(),
    callController('/healthz', 'GET'),
  ])
  return data && { ...data, controller_running }
}
