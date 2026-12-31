import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomInt } from 'node:crypto'

// How a backup is locked before it leaves the school. Cloudflare never sees the key.
//
// A file is cut into parts of 8 MB, which are also the parts it is uploaded in. The first one begins with a
// header: 8 bytes that name the format, 16 random bytes (salt) and 8 bytes that tell whether a recovery key
// fits. Each part ends with a tag. The part's number, whether it is the last one and the file's name are
// locked in too, so a part that is missing, moved, changed or from another backup is noticed.

export const PART = 8 * 1024 * 1024
export const HEADER = 32
const TAG = 16
const FORMAT = Buffer.from('SERPBAK1')
// No I, L, O or U, which are easily misread on paper.
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export class WrongKey extends Error {}

/** 125 random bits, written as five groups of five. */
export const newRecoveryKey = () => Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(32)]).join('')).join('-')

/** What someone typed from paper, in the form it is stored, or null when it cannot be a key. */
export function readRecoveryKey(text: string): string | null {
  const letters = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return letters.length === 25 && [...letters].every((letter) => LETTERS.includes(letter)) ? letters.match(/.{5}/g)!.join('-') : null
}

const partCount = (size: number) => 1 + Math.max(0, Math.ceil((size - (PART - HEADER - TAG)) / (PART - TAG)))
export const lockedSize = (size: number) => size + HEADER + partCount(size) * TAG
export const openedSize = (locked: number) => locked - HEADER - Math.ceil(locked / PART) * TAG

function derive(recoveryKey: string, salt: Uint8Array) {
  const bytes = Buffer.from(hkdfSync('sha256', recoveryKey, salt, 'school-erp backup', 40))
  return { key: bytes.subarray(0, 32), check: bytes.subarray(32) }
}

/** Whether the recovery key belongs to the file that begins with these bytes. */
export function keyFits(header: Uint8Array, recoveryKey: string): boolean {
  if (header.length < HEADER || !FORMAT.equals(header.subarray(0, 8))) return false
  return derive(recoveryKey, header.subarray(8, 24)).check.equals(header.subarray(24, HEADER))
}

function nonce(number: number, last: boolean) {
  const iv = Buffer.alloc(12)
  iv.writeUInt32BE(number, 7)
  iv[11] = last ? 1 : 0
  return iv
}

/** The locked parts of a file. All but the last are exactly 8 MB, as an upload in parts needs. */
export async function* lockFile(read: (offset: number, length: number) => Promise<Uint8Array>, size: number, name: string, recoveryKey: string): AsyncGenerator<Buffer> {
  const salt = randomBytes(16)
  const { key, check } = derive(recoveryKey, salt)
  const header = Buffer.concat([FORMAT, salt, check])
  const count = partCount(size)
  let offset = 0
  for (let number = 0; number < count; number++) {
    const start = number ? Buffer.alloc(0) : header
    const length = Math.min(PART - TAG - start.length, size - offset)
    const cipher = createCipheriv('aes-256-gcm', key, nonce(number, number === count - 1))
    cipher.setAAD(Buffer.concat([header, Buffer.from(name)]))
    const locked = Buffer.concat([cipher.update(await read(offset, length)), cipher.final()])
    offset += length
    yield Buffer.concat([start, locked, cipher.getAuthTag()])
  }
}

/** Opens a locked file as it arrives. Throws when the key is wrong or anything is not as it was saved. */
export async function* openFile(source: AsyncIterable<Uint8Array>, lockedBytes: number, name: string, recoveryKey: string): AsyncGenerator<Buffer> {
  const count = Math.ceil(lockedBytes / PART)
  let header: Buffer | null = null
  let key = Buffer.alloc(0)
  let number = 0
  let waiting: Uint8Array[] = []
  let held = 0

  const open = (part: Buffer) => {
    if (!header) {
      header = Buffer.from(part.subarray(0, HEADER))
      if (!keyFits(header, recoveryKey)) throw new WrongKey('The recovery key does not fit this backup')
      key = derive(recoveryKey, header.subarray(8, 24)).key
      part = part.subarray(HEADER)
    }
    if (number >= count || part.length < TAG) throw new Error('The saved backup has the wrong size')
    const decipher = createDecipheriv('aes-256-gcm', key, nonce(number, number === count - 1), { authTagLength: TAG })
    decipher.setAAD(Buffer.concat([header, Buffer.from(name)]))
    decipher.setAuthTag(part.subarray(-TAG))
    number++
    return Buffer.concat([decipher.update(part.subarray(0, -TAG)), decipher.final()])
  }

  for await (let bytes of source) {
    while (held + bytes.length >= PART) {
      const missing = PART - held
      const part = Buffer.concat([...waiting, bytes.subarray(0, missing)])
      bytes = bytes.subarray(missing)
      waiting = []
      held = 0
      yield open(part)
    }
    if (bytes.length) waiting.push(bytes)
    held += bytes.length
  }
  if (held) yield open(Buffer.concat(waiting))
  if (number !== count || !count) throw new Error('The saved backup is not complete')
}
