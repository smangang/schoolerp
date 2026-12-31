import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backupTime, formatSize, isCopyOld, isOverdue } from './backups.ts'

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
