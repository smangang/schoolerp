import assert from 'node:assert/strict'
import test from 'node:test'
import { addDays, checkFiles, checkHomework, dueLabel, fileLabels } from './homework.ts'

const NOW = '2026-12-31'
const form = (fields: { title?: string; description?: string; due_date?: string }) => { const data = new FormData(); for (const [key, value] of Object.entries(fields)) data.set(key, value); return data }

test('homework text is tidied and checked', () => {
  assert.deepEqual(checkHomework(form({ title: '  Sums   1 ', description: 'a\r\nb ', due_date: '2027-01-04' }), null, NOW), { value: { title: 'Sums 1', description: 'a\nb', due_date: '2027-01-04' } })
  assert.deepEqual(checkHomework(form({ title: 'Notes' }), null, NOW), { value: { title: 'Notes', description: null, due_date: null } })
  assert.ok('value' in checkHomework(form({ title: 'x', due_date: NOW }), null, NOW))
  for (const bad of [{ title: ' ' }, { title: 'x'.repeat(121) }, { title: 'x', due_date: '2026-12-30' }, { title: 'x', due_date: '2027-02-30' }, { title: 'x', due_date: '2029-01-01' }, { title: 'x', description: 'y'.repeat(4001) }]) {
    assert.ok('error' in checkHomework(form(bad), null, NOW), JSON.stringify(bad).slice(0, 60))
  }
  assert.ok('value' in checkHomework(form({ title: 'x', due_date: '2026-12-01' }), '2026-12-01', NOW), 'an old date can stay')
})

test('files are limited in number and size', () => {
  const file = (mb: number) => ({ name: 'a.pdf', size: mb * 1024 * 1024 })
  assert.equal(checkFiles([file(1), file(10)]), null)
  assert.match(checkFiles([file(11)])!, /a\.pdf is larger/)
  assert.equal(checkFiles([file(1)], 0, 1024 * 1024), null)
  assert.match(checkFiles([file(1.1)], 0, 1024 * 1024)!, /larger than 1 MB/)
  assert.match(checkFiles([file(9), file(9), file(9)])!, /together/)
  assert.match(checkFiles([file(1), file(1)], 4)!, /up to 5/)
})

test('due dates in words', () => {
  assert.equal(addDays(NOW, 1), '2027-01-01')
  assert.equal(dueLabel(null, NOW), 'Notes')
  assert.equal(dueLabel(NOW, NOW), 'Due today')
  assert.equal(dueLabel('2027-01-01', NOW), 'Due tomorrow')
  assert.match(dueLabel('2027-01-04', NOW), /^Due Monday,? 4 January$/)
  assert.match(dueLabel('2026-12-30', NOW), /^Was due Wednesday,? 30 December$/)
})

test('files are named by kind', () => {
  assert.deepEqual(fileLabels(['h/a.jpg', 'h/b.pdf', 'h/c.png']).map(({ label }) => label), ['Photo 1', 'PDF 1', 'Photo 2'])
  assert.equal(fileLabels(['h/a.jpg'])[0].name, 'a.jpg')
})
