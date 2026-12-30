// Decides whether a request came from the internet or from the school network.
//
// Behind Docker Desktop every visitor appears to come from the same 172.x address,
// so the sender's IP says nothing. Two other signals do: Cloudflare adds its own
// headers to everything that passes through the tunnel, and a visitor on the
// school network typed a private address or a local name.

const CLOUDFLARE_HEADERS = ['cf-connecting-ip', 'cf-ray', 'cdn-loop']

const PRIVATE_IPV4 =
  /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)\d{1,3}(\.\d{1,3}){0,2}$/

export function isLocalHost(host: string | null, extraNames = process.env.SCHOOL_LAN_HOSTNAMES ?? ''): boolean {
  if (!host) return false
  const name = host.toLowerCase().replace(/:\d+$/, '')
  if (name.startsWith('[')) return /^\[(::1|f[cd][0-9a-f]{2}:.*|fe80:.*)\]$/.test(name)
  if (/^[\d.]+$/.test(name)) return PRIVATE_IPV4.test(name) && name.split('.').length === 4
  // School-PC, localhost, school.local
  if (/^[a-z0-9-]+(\.local)?$/.test(name)) return true
  return extraNames.toLowerCase().split(',').map((extra) => extra.trim()).includes(name)
}

/** Anything that is not clearly local counts as external. */
export function isExternalRequest(headers: Headers): boolean {
  return CLOUDFLARE_HEADERS.some((name) => headers.has(name)) || !isLocalHost(headers.get('host'))
}
