import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseAdmission } from './admission-form.ts'
import { isDate, today } from './dates.ts'
import { detectFileType, mimeForPath } from './file-type.ts'
import { createRateLimit } from './rate-limit.ts'
import { slugify } from './slug.ts'

test('files are recognised by content', () => {
  const type = (...bytes: number[]) => detectFileType(new Uint8Array(bytes))?.ext
  assert.equal(type(0xff, 0xd8, 0xff, 0xe0), 'jpg')
  assert.equal(type(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'png')
  assert.equal(detectFileType(Buffer.from('RIFF1234WEBPVP8 '))?.ext, 'webp')
  assert.equal(detectFileType(Buffer.from('%PDF-1.7'))?.ext, 'pdf')
  for (const bad of ['', '<svg xmlns=', '<!doctype html>', 'MZ', 'RIFF1234WAVE']) assert.equal(detectFileType(Buffer.from(bad)), null, bad)
  assert.equal(mimeForPath('a/b.pdf'), 'application/pdf')
  assert.equal(mimeForPath('a/b.html'), undefined)
})

test('titles become addresses', () => {
  assert.equal(slugify('Annual Sports Day, 2027!'), 'annual-sports-day-2027')
  assert.equal(slugify('Café  — résumé'), 'cafe-resume')
  assert.equal(slugify('ꯃꯅꯤꯄꯨꯔ'), '')
  assert.ok(!slugify(`${'a'.repeat(59)} bcd`).endsWith('-'))
})

test('dates follow the school clock', () => {
  assert.equal(today(new Date('2026-12-30T20:00:00Z')), '2026-12-31')
  assert.equal(isDate('2024-02-29'), true)
  for (const bad of ['2026-02-29', '2026-13-01', '30-12-2026', '']) assert.equal(isDate(bad), false, bad)
})

test('the rate limit opens again after the window', () => {
  const allow = createRateLimit(2, 1000)
  assert.deepEqual([allow('a', 0), allow('a', 1), allow('a', 2), allow('b', 2)], [true, true, false, true])
  assert.equal(allow('a', 1500), true)
})

const good = {
  applicant_name: ' Linthoi ', dob: '2019-05-04', gender: 'Female', applying_class_id: '20000000-0000-0000-0000-000000000001',
  parent_name: 'Ibemhal', phone: '+91 98765 43210', address: 'Imphal',
}
const parse = (changes: Record<string, string> = {}) => {
  const form = new FormData()
  for (const [key, value] of Object.entries({ ...good, ...changes })) form.set(key, value)
  return parseAdmission(form, new Date('2026-12-30T06:00:00Z'))
}

test('a complete application is accepted and tidied', () => {
  const result = parse()
  assert.ok('value' in result)
  assert.equal(result.value.applicant_name, 'Linthoi')
  assert.equal(result.value.email, null)
})

test('bad answers are refused', () => {
  const cases: Record<string, string>[] = [
    { applicant_name: ' ' }, { dob: '2027-01-01' }, { dob: '2019-02-30' }, { gender: 'x' }, { applying_class_id: '1' },
    { phone: '------' }, { phone: 'call me' }, { email: 'nope' }, { address: '' }, { address: 'x'.repeat(501) },
  ]
  for (const bad of cases) assert.ok('error' in parse(bad), JSON.stringify(bad))
})
