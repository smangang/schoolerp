import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isBucketName, readList, readR2Host, sign } from './r2.ts'

// The worked examples in Amazon's documentation of Signature Version 4.
const KEY = 'AKIAIOSFODNN7EXAMPLE'
const SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
const host = 'examplebucket.s3.amazonaws.com'
const when = new Date('2013-05-24T00:00:00Z')
const signature = (request: Parameters<typeof sign>[0]) => sign(request, KEY, SECRET, when, 'us-east-1').headers.authorization.split('Signature=')[1]

test('signs like the published examples', () => {
  assert.equal(signature({ method: 'GET', host, path: '/test.txt', headers: { range: 'bytes=0-9' } }), 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41')
  assert.equal(signature({ method: 'GET', host, path: '/', query: { prefix: 'J', 'max-keys': '2' } }), '34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7')
  assert.equal(signature({ method: 'GET', host, path: '/', query: { lifecycle: '' } }), 'fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543')
})

test('accepts only Cloudflare R2 as the place for backups', () => {
  const id = '0123456789abcdef0123456789abcdef'
  assert.equal(readR2Host(id), `${id}.r2.cloudflarestorage.com`)
  assert.equal(readR2Host(` https://${id}.eu.r2.cloudflarestorage.com/school `), `${id}.eu.r2.cloudflarestorage.com`)
  for (const text of ['', 'http://127.0.0.1', `${id}.r2.cloudflarestorage.com.evil.example`, `x@${id}.r2.cloudflarestorage.com`, `https://${id}.r2.dev`]) assert.equal(readR2Host(text), null)
  assert.ok(isBucketName('school-backups') && !isBucketName('School') && !isBucketName('a/b') && !isBucketName('-ab'))
})

test('reads the list of files', () => {
  assert.deepEqual(readList('<ListBucketResult><Contents><Key>a.enc</Key><Size>12</Size></Contents><Contents><Size>3</Size><Key>b</Key></Contents></ListBucketResult>'), [{ key: 'a.enc', size: 12 }, { key: 'b', size: 3 }])
})
