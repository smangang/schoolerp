import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { HEADER, keyFits, lockedSize, lockFile, newRecoveryKey, openedSize, openFile, PART, readRecoveryKey, WrongKey } from './cloud-file.ts'

const NAME = 'school-backup-2026-12-31-1500.tar'
const key = newRecoveryKey()
async function lock(data: Buffer, name = NAME) {
  const parts: Buffer[] = []
  for await (const part of lockFile(async (offset, length) => data.subarray(offset, offset + length), data.length, name, key)) parts.push(part)
  return parts
}
async function open(parts: Buffer[], name = NAME, with_ = key, size = parts.reduce((sum, part) => sum + part.length, 0), step = 700_001) {
  const all = Buffer.concat(parts)
  async function* source() { for (let i = 0; i < all.length; i += step) yield all.subarray(i, i + step) }
  const opened: Buffer[] = []
  for await (const part of openFile(source(), size, name, with_)) opened.push(part)
  return Buffer.concat(opened)
}

test('a file comes back the same, at every size around a part', async () => {
  const first = PART - HEADER - 16
  const data = randomBytes(2 * PART + 5)
  for (const size of [0, 1, first - 1, first, first + 1, first + PART - 16, first + PART - 15, data.length]) {
    const parts = await lock(data.subarray(0, size))
    assert.ok(parts.slice(0, -1).every((part) => part.length === PART) && parts.at(-1)!.length <= PART)
    const total = parts.reduce((sum, part) => sum + part.length, 0)
    assert.equal(total, lockedSize(size))
    assert.equal(openedSize(total), size)
    assert.ok((await open(parts)).equals(data.subarray(0, size)))
  }
})

test('damage, missing parts, another name and another key are noticed', async () => {
  const parts = await lock(randomBytes(2 * PART + 5))
  const changed = parts.map((part) => Buffer.from(part))
  changed[1][100] ^= 1
  await assert.rejects(open(changed))
  await assert.rejects(open(parts.slice(0, 2)))
  await assert.rejects(open(parts.slice(0, 2), NAME, key, parts.reduce((sum, part) => sum + part.length, 0)))
  await assert.rejects(open([parts[1], parts[0], parts[2]]))
  await assert.rejects(open(parts, 'school-backup-2027-01-01-1500.tar'))
  await assert.rejects(open(parts, NAME, newRecoveryKey()), WrongKey)
  assert.equal(keyFits(parts[0].subarray(0, HEADER), key), true)
  assert.equal(keyFits(Buffer.alloc(HEADER), key), false)
})

test('a recovery key can be typed from paper', () => {
  assert.match(key, /^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/)
  assert.equal(readRecoveryKey(` ${key.toLowerCase().replaceAll('-', ' ')} `), key)
  assert.equal(readRecoveryKey('OIL00-11111-22222-33333-44444'), '01100-11111-22222-33333-44444')
  for (const text of ['', key.slice(1), `${key}A`, 'UUUUU-11111-22222-33333-44444']) assert.equal(readRecoveryKey(text), null)
})
