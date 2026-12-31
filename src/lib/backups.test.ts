import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backupOf, backupTime, cloudName, formatSize, isCopyOld, isOverdue, toRemove } from './backups.ts'

test('reads the time from a backup name and refuses other files', () => {
  assert.equal(backupTime('school-backup-2026-12-31-1500.tar'), '2026-12-31T09:30:00.000Z')
  for (const name of ['../.env', 'school-backup-2026-12-31-1500.partial', 'school-backup-2026-13-31-1500.tar', 'x/school-backup-2026-12-31-1500.tar', '.restore-choice']) assert.equal(backupTime(name), null)
})

test('shows sizes people can compare', () => {
  assert.deepEqual([10, 300_000, 2_500_000, 52_428_800, 3 * 1024 ** 3].map(formatSize), ['1 KB', '293 KB', '2.4 MB', '50 MB', '3.0 GB'])
})

test('warns after two days without a backup and a week without a copy', () => {
  const now = Date.parse('2027-01-10T10:00:00Z')
  assert.equal(isOverdue(null, now), true)
  assert.equal(isOverdue('2027-01-08T11:00:00Z', now), false)
  assert.equal(isOverdue('2027-01-08T09:00:00Z', now), true)
  assert.equal(isCopyOld('2027-01-04T10:00:00Z', now), false)
  assert.equal(isCopyOld('2027-01-02T10:00:00Z', now), true)
})

test('knows its own files in the cloud', () => {
  assert.equal(backupOf(cloudName('school-backup-2026-12-31-1500.tar')), 'school-backup-2026-12-31-1500.tar')
  for (const name of ['school-backup-2026-12-31-1500.tar', 'photo.enc', '../school-backup-2026-12-31-1500.tar.enc']) assert.equal(backupOf(name), null)
})

test('keeps 7 days, 5 weeks and 12 months in the cloud, and never touches other files', () => {
  const files: string[] = ['notes.txt']
  for (let i = 0; i < 500; i++) files.push(`school-backup-${new Date(Date.parse('2027-06-30T00:00:00Z') - i * 86_400_000).toISOString().slice(0, 10)}-1500.tar`)
  files.push('school-backup-2027-06-30-0900.tar', 'school-backup-2027-06-20-0900.tar')
  const gone = new Set(toRemove(files, Date.parse('2027-06-30T10:00:00Z')))
  const kept = files.filter((file) => !gone.has(file))
  assert.ok(kept.includes('notes.txt') && kept.includes('school-backup-2027-06-30-0900.tar') && !kept.includes('school-backup-2027-06-20-0900.tar'))
  assert.deepEqual(kept.filter((file) => file.endsWith('1500.tar')).map((file) => file.slice(14, 24)), [
    '2027-06-30', '2027-06-29', '2027-06-28', '2027-06-27', '2027-06-26', '2027-06-25', '2027-06-24', '2027-06-20', '2027-06-13', '2027-06-06',
    '2027-05-31', '2027-04-30', '2027-03-31', '2027-02-28', '2027-01-31', '2026-12-31', '2026-11-30', '2026-10-31', '2026-09-30', '2026-08-31', '2026-07-31',
  ])
  assert.deepEqual(toRemove([]), [])
})
