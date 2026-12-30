import { createCipheriv, randomBytes } from 'node:crypto'

/** Seals a value for the database: v1:base64(iv | tag | ciphertext). Opened by tunnel-controller/lib.mjs. */
export function sealSecret(value: string, keyHex = process.env.SETTINGS_ENCRYPTION_KEY ?? ''): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv)
  const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64')}`
}
