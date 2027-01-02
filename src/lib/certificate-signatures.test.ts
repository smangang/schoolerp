import assert from 'node:assert/strict'
import test from 'node:test'
import { inkOnly, pngSize, readSignatures, signKey, signKeys } from './certificate-signatures.ts'

test('titles are told apart without their additions', () => {
  assert.equal(signKey('Principal, with school seal'), 'principal')
  assert.deepEqual(signKeys([['Prepared by', 'Principal, with school seal'], ['School seal', 'Principal'], ['Class teacher', ' ']]), ['principal', 'prepared by', 'school seal'])
})

test('stored signatures are read, and anything else is none', () => {
  assert.deepEqual(readSignatures({ principal: { path: 'a', name: 'Dr Rao' }, x: 3 }), { principal: { path: 'a', name: 'Dr Rao' } })
  for (const bad of [null, {}, 'x', { a: null }]) assert.equal(readSignatures(bad), null)
})

/** Blue ink on paper that gets darker to the right, as in a photo. */
function photo(width: number, height: number, ink: (x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(ink(x, y) ? [30, 40, 120, 255] : [1, 1, 1].map(() => 240 - (x / width) * 90).concat(255), (y * width + x) * 4)
  return { data, width, height }
}

test('the paper goes and the ink stays', () => {
  const cut = inkOnly(photo(400, 200, (x, y) => x >= 50 && x < 350 && y >= 90 && y < 96))!
  assert.deepEqual(cut.box, { x: 50, y: 90, width: 300, height: 6 })
  const alpha = (x: number, y: number) => cut.data[(y * 400 + x) * 4 + 3]
  assert.equal(alpha(10, 10), 0)
  assert.equal(alpha(395, 195), 0)
  assert.equal(alpha(60, 92), 255)
  assert.equal(alpha(340, 92), 255)
})

test('a picture without a signature is refused, and a cut one is kept', () => {
  assert.equal(inkOnly(photo(200, 100, () => false)), null)
  const clear = photo(200, 100, (x, y) => x > 20 && x < 90 && y > 30 && y < 50)
  for (let i = 0; i < clear.data.length; i += 4) if (clear.data[i] !== 30) clear.data[i + 3] = 0
  assert.deepEqual(inkOnly(clear)!.box, { x: 21, y: 31, width: 69, height: 19 })
})

test('the size of a PNG is read', () => {
  const head = new Uint8Array(24)
  new DataView(head.buffer).setUint32(16, 640)
  new DataView(head.buffer).setUint32(20, 200)
  assert.deepEqual(pngSize(head), { width: 640, height: 200 })
})
