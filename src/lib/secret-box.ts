import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/** Seals a value for the database: v1:base64(iv | tag | ciphertext). Opened by tunnel-controller/lib.mjs. */
export function sealSecret(value: string, keyHex = process.env.SETTINGS_ENCRYPTION_KEY ?? ''): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv)
  const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64')}`
}

/** Opens a sealed value. Null when it was sealed with another key, as after restoring a backup from another PC. */
export function openSecret(sealed: string, keyHex = process.env.SETTINGS_ENCRYPTION_KEY ?? ''): string | null {
  try {
    const data = Buffer.from(sealed.replace(/^v1:/, ''), 'base64')
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), data.subarray(0, 12), { authTagLength: 16 })
    decipher.setAuthTag(data.subarray(12, 28))
    return decipher.update(data.subarray(28), undefined, 'utf8') + decipher.final('utf8')
  } catch {
    return null
  }
}
