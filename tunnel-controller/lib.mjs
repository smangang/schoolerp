import { createDecipheriv } from 'node:crypto'

/** Reads the assigned URL. api.trycloudflare.com also shows up, in error lines. */
export function findQuickTunnelUrl(line) {
  const match = line.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)
  return match ? match[0] : null
}

/** Opens a value sealed by src/lib/secret-box.ts: v1:base64(iv | tag | ciphertext). */
export function openSecret(sealed, keyHex) {
  const [version, data] = sealed.split(':')
  if (version !== 'v1') throw new Error('Unknown secret format')
  const raw = Buffer.from(data, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}

/** Turns cloudflared output into something the principal can act on. */
export function explainFailure(output, mode) {
  if (/token is not valid|Unauthorized|Invalid tunnel secret|Tunnel not found/i.test(output)) {
    return mode === 'NAMED_TUNNEL'
      ? 'Cloudflare rejected the tunnel token. Copy it again from the Cloudflare dashboard.'
      : 'The temporary address expired. A new one is being requested.'
  }
  if (/429|Too Many Requests|1015/i.test(output)) {
    return 'Cloudflare is limiting new temporary addresses. The server will try again by itself.'
  }
  return 'This PC cannot reach Cloudflare. Check the internet connection. The server keeps trying.'
}

/** Seconds to wait before starting cloudflared again after n failures in a row. */
export const retryDelay = (failures) => Math.min(5 * 2 ** Math.max(0, failures - 1), 120)

/**
 * What cloudflared should be running, or null for nothing.
 * While access is paused, a tunnel that is already up stays connected: the portal
 * itself turns visitors away with the local-only page, and the temporary address
 * survives until access is turned back on. A paused server never starts a tunnel.
 */
export function desiredTunnel(settings, running) {
  const wanted =
    settings.tunnel_mode === 'NAMED_TUNNEL'
      ? { mode: 'NAMED_TUNNEL', sealedToken: settings.cloudflare_tunnel_token }
      : { mode: 'QUICK_TUNNEL', sealedToken: null }
  if (settings.online_access_enabled) return wanted
  return running && sameTunnel(running, wanted) ? wanted : null
}

export const sameTunnel = (a, b) => a?.mode === b?.mode && a?.sealedToken === b?.sealedToken
