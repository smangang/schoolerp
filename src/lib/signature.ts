import { createHmac, timingSafeEqual } from 'node:crypto'

/** Whether someone who knows the secret signed this text, with HMAC-SHA256 written in hex. */
export function isSigned(text: string, signature: unknown, secret: string): boolean {
  if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) return false
  return timingSafeEqual(createHmac('sha256', secret).update(text).digest(), Buffer.from(signature, 'hex'))
}
