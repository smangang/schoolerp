import assert from 'node:assert/strict'
import test from 'node:test'
import { checkFields, dateInWords, letter, transferLines, type CertificateDetails } from './certificates.ts'

const details: CertificateDetails = {
  name: 'Asha Devi', admission_no: 'S-1', class_name: 'Class 5 A', guardian: 'Mina Devi', dob: '2015-05-31', year: '2027', studying: true, fields: { purpose: 'a passport', conduct: 'good' },
}

test('a date of birth is written in words', () => {
  assert.equal(dateInWords('2015-05-31'), 'thirty-first May two thousand fifteen')
  assert.equal(dateInWords('1999-01-02'), 'second January one thousand nine hundred ninety-nine')
})

test('needed fields and dates are checked', () => {
  const typed: Record<string, string> = { last_class: 'Class 5', conduct: 'Good', applied: '2027-01-02', left: '2027-01-05', reason: 'Moving' }
  assert.deepEqual(checkFields('TC', (key) => typed[key] ?? ''), { fields: typed })
  assert.match((checkFields('TC', (key) => (key === 'reason' ? '' : typed[key] ?? '')) as { error: string }).error, /Reason/)
  assert.ok('error' in checkFields('TC', (key) => (key === 'left' ? '2027-02-30' : typed[key] ?? '')))
  assert.ok('error' in checkFields('TC', (key) => (key === 'admitted' ? '2027-01-06' : typed[key] ?? '')))
  assert.ok('error' in checkFields('Bonafide', () => 'x'.repeat(201)))
})

test('letters fit students who are here and who have left', () => {
  assert.equal(letter('Bonafide', details)[0], 'This is to certify that Asha Devi, child of Mina Devi, is a bonafide student of this school, studying in Class 5 A in the school year 2027. The admission number is S-1, and the date of birth in the school’s records is 31 May 2015.')
  assert.equal(letter('Bonafide', details)[1], 'This certificate is issued for a passport.')
  const left = letter('Character', { ...details, guardian: null, studying: false, fields: { conduct: 'good' } })
  assert.equal(left[0], 'This is to certify that Asha Devi studied at this school, last in Class 5 A, with admission number S-1.')
  assert.equal(left.length, 2)
})

test('a transfer certificate keeps empty lines to fill in by hand', () => {
  const lines = transferLines({ ...details, fields: { left: '2027-01-05' } })
  assert.equal(lines.length, 21)
  assert.equal(lines.find(({ label }) => label.startsWith('Date of leaving'))?.value, '5 January 2027')
  assert.equal(lines.find(({ label }) => label.startsWith('Mother'))?.value, '')
})
