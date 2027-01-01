import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'
import { byBucket, DEMO_ACCOUNTS, demoFiles, personPicture } from './demo.ts'
import { detectFileType } from './file-type.ts'

test('no demo account can be reached', () => {
  assert.equal(new Set(DEMO_ACCOUNTS.map(({ email }) => email)).size, 13)
  for (const { email } of DEMO_ACCOUNTS) assert.match(email, /\.invalid$/)
})

test('pictures are whole PNG files', () => {
  const picture = personPicture(0)
  assert.equal(detectFileType(picture)?.ext, 'png')
  const length = picture.readUInt32BE(33)
  assert.equal(inflateSync(picture.subarray(41, 41 + length)).length, (300 * 3 + 1) * 375)
  assert.equal(picture.subarray(-12).toString('hex'), '0000000049454e44ae426082')
})

test('files lie where the portal looks for them', () => {
  const { files, known } = demoFiles()
  assert.equal(known.all.length, files.length)
  assert.match(known.expense.path, new RegExp(`^${known.expense.id}/[0-9a-f-]{36}\\.png$`))
  const buckets = byBucket(known.all)
  assert.deepEqual(buckets.get('admissions'), known.admission.documents.map(({ path }) => path))
  assert.equal(buckets.get('students')?.length, 8)
})
