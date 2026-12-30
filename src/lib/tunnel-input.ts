// Cleans up what an admin pastes into the custom domain form.

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/

/** Accepts "https://Portal.School.in/" as well as "portal.school.in". */
export function parseDomain(input: string): string | null {
  const domain = input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  return domain.length <= 253 && DOMAIN.test(domain) ? domain : null
}

/** Finds the token on its own or inside a pasted "cloudflared ... --token ..." command. */
export function parseTunnelToken(input: string): string | null {
  const token = input.match(/eyJ[A-Za-z0-9+/_-]+={0,2}/)?.[0]
  if (!token) return null
  try {
    // Account, tunnel id and secret, as issued by Cloudflare.
    const { a, t, s } = JSON.parse(atob(token.replace(/-/g, '+').replace(/_/g, '/')))
    return a && t && s ? token : null
  } catch {
    return null
  }
}
