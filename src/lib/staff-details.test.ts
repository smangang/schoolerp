import assert from 'node:assert/strict'
import test from 'node:test'
import * as d from './staff-details.ts'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.append(key, value)
  return data
}
const error = (result: object) => ('error' in result ? String(result.error) : '')
const now = '2027-01-02'

test('education needs a kind and a name, and Class X names itself', () => {
  const ten = d.checkEducation(form({ level: 'ClassX', year: '2001' }), now)
  assert.ok('value' in ten && ten.value.name === 'Class X' && ten.value.year === 2001 && ten.value.institute === null)
  assert.match(error(d.checkEducation(form({ level: 'Graduate' }), now)), /name/)
  assert.match(error(d.checkEducation(form({ level: 'toString', name: 'B.A.' }), now)), /Choose/)
  for (const year of ['2028', '12', '1900']) assert.match(error(d.checkEducation(form({ level: 'Graduate', name: 'B.A.', year }), now)), /year/)
})

test('an earlier job lies in the past', () => {
  const job = { employer: 'Hill  School', job_title: 'Teacher', starts: '2019-04-01', ends: '2021-03-31', teaching: 'on' }
  const ok = d.checkJob(form(job), now)
  assert.ok('value' in ok && ok.value.employer === 'Hill School' && ok.value.teaching)
  for (const wrong of [{ ends: '2019-03-31' }, { ends: '2027-01-03' }, { starts: '2019-02-30' }, { employer: ' ' }, { detail: 'x'.repeat(301) }] as Record<string, string>[]) assert.ok(error(d.checkJob(form({ ...job, ...wrong }), now)), JSON.stringify(wrong))
})

test('only the last digits of an Aadhaar number are taken', () => {
  assert.match(error(d.checkDocument(form({ kind: 'Aadhaar', number: '1234 5678 9012' }))), /last 4/)
  assert.ok('value' in d.checkDocument(form({ kind: 'Aadhaar', number: '9012' })))
  assert.ok('value' in d.checkDocument(form({ kind: 'Aadhaar' })))
  assert.match(error(d.checkDocument(form({ kind: 'Other' }))), /Write what/)
})

test('a licence is offered to other staff, and a kind in use stays', () => {
  assert.ok(!d.documentKinds('Teaching').includes('Licence') && d.documentKinds('Teaching', 'Licence').includes('Licence'))
  assert.ok(d.documentKinds('NonTeaching').includes('Licence') && !d.documentKinds('NonTeaching').includes('Eligibility'))
})

test('documents run out', () => {
  assert.deepEqual([null, '2027-01-01', '2027-01-02', '2027-02-01', '2027-02-02'].map((day) => d.validity(day, now)), [null, 'over', 'soon', 'soon', null])
})

test('time that overlaps counts once', () => {
  assert.equal(d.monthsWorked([{ starts: '2020-01-01', ends: '2020-12-31' }, { starts: '2020-07-01', ends: '2021-06-30' }, { starts: '2020-02-01', ends: '2020-03-01' }]), 18)
  assert.deepEqual([0, 1, 12, 27].map(d.spell), ['less than a month', '1 month', '1 year', '2 years 3 months'])
})

test('only teaching adds to the experience of a teacher', () => {
  const jobs = [{ starts: '2023-01-02', ends: '2025-01-01', teaching: false }]
  const person = { joined_on: '2025-01-02', left_on: null }
  assert.deepEqual(d.experience({ kind: 'Teaching', ...person }, jobs, now), { total: 24, here: 24 })
  assert.deepEqual(d.experience({ kind: 'NonTeaching', ...person }, jobs, now), { total: 48, here: 24 })
  assert.equal(d.experience({ kind: 'Teaching', joined_on: '2027-06-01', left_on: null }, [], now).total, 0)
})

test('papers are named by what they are', () => {
  const paths = ['e/marksheet-1.pdf', 'e/certificate-2.jpg', 'e/marksheet-3.png', 'e/4.pdf']
  assert.deepEqual(d.paperLabels('staff_education', paths).map(({ label }) => label), ['Certificate', 'Marksheet 1', 'Marksheet 2', 'File'])
  assert.deepEqual(d.papersOf(paths, 'marksheet'), ['e/marksheet-1.pdf', 'e/marksheet-3.png'])
  assert.deepEqual(d.paperLabels('staff_jobs', ['e/letter-1.pdf']), [{ name: 'letter-1.pdf', label: 'Experience letter' }])
})
