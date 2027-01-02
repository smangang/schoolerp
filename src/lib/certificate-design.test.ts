import assert from 'node:assert/strict'
import test from 'node:test'
import { checkDesign, DEFAULT_DESIGNS, designColors, frame, inlineName, nameLook, PLACEHOLDERS, readDesign, SAMPLE, STYLES, wordingLines, wordingProblem, type Style } from './certificate-design.ts'
import { CERTIFICATE_TYPES, type CertificateDetails } from './certificates.ts'

const details: CertificateDetails = {
  name: 'Asha Devi', admission_no: 'S-1', class_name: 'Class 5 A', guardian: 'Mina Devi', dob: '2015-05-31', year: '2027', studying: true, fields: { purpose: 'a passport', conduct: 'good' },
}
const lines = (type: 'Bonafide' | 'Character' | 'Event' | 'Merit' | 'Provisional', given: CertificateDetails) => wordingLines(DEFAULT_DESIGNS[type].wording, given, '2027-01-02').map(({ text }) => text)

test('the portal’s own designs pass its checks', () => {
  for (const type of CERTIFICATE_TYPES) {
    assert.deepEqual(checkDesign(type, DEFAULT_DESIGNS[type]), { design: DEFAULT_DESIGNS[type] }, type)
    for (const { text } of wordingLines(DEFAULT_DESIGNS[type].wording, SAMPLE[type], '2027-01-02')) assert.doesNotMatch(text, /[{}[\]]/)
  }
})

test('wordings fit students who are here and who have left', () => {
  assert.deepEqual(lines('Bonafide', details), ['This is to certify that Asha Devi, child of Mina Devi, is a bonafide student of this school, studying in Class 5 A in the school year 2027. The admission number is S-1, and the date of birth in the school’s records is 31 May 2015.', 'This certificate is issued for a passport.'])
  const left = lines('Character', { ...details, guardian: null, studying: false, fields: { conduct: 'good' } })
  assert.deepEqual(left, ['This is to certify that Asha Devi studied at this school, last in Class 5 A, with admission number S-1.', 'To the best of our knowledge, the student’s character and conduct were good.'])
  assert.equal(lines('Merit', SAMPLE.Merit)[2], 'of Class 5 A for securing the first rank in the class with 94.5% in the school year 2026-2027.')
  assert.equal(lines('Provisional', { ...details, fields: { exam: 'HSLC Examination' } })[0], 'This is to certify that Asha Devi, child of Mina Devi, of Class 5 A, with admission number S-1, has passed the HSLC Examination.')
  assert.deepEqual(wordingLines(DEFAULT_DESIGNS.Event.wording, SAMPLE.Event, '2027-01-02').map(({ large }) => large), [false, true, false])
})

test('a wording with a mistake is refused', () => {
  assert.equal(wordingProblem('Event', '{name} for {award}'), null)
  assert.match(wordingProblem('Event', '{name} for {conduct}')!, /\{conduct\}/)
  assert.match(wordingProblem('Event', '{name for {award}')!, /stands alone/)
  assert.match(wordingProblem('Event', '{name} [for [a] {award}]')!, /stands alone/)
  assert.match(wordingProblem('Event', 'For {award}')!, /needs \{name\}/)
  assert.ok(PLACEHOLDERS.Merit.includes('rank'))
})

test('a stored design is completed, and a broken one replaced', () => {
  assert.deepEqual(readDesign('TC', { style: 'classic' }), { ...DEFAULT_DESIGNS.TC, style: 'classic' })
  assert.deepEqual(readDesign('TC', null), DEFAULT_DESIGNS.TC)
  assert.deepEqual(readDesign('Merit', { main: 'red' }), DEFAULT_DESIGNS.Merit)
  assert.equal(readDesign('TC', { landscape: true }).landscape, false)
  assert.ok('error' in checkDesign('Merit', { background: '../students/a.jpg' }))
  assert.ok('error' in checkDesign('Merit', { signs: ['', ' '] }))
})

test('frames stay on the paper, and text can be read', () => {
  const colors = designColors({ main: '#ffee88', accent: null }, { main: '#1d3c8f', accent: '#f6c637' })
  assert.notEqual(colors.main, '#ffee88')
  for (const style of Object.keys(STYLES) as Style[]) for (const landscape of [true, false]) {
    for (const { d } of frame({ style, landscape, signs: ['Principal'] }, colors)) assert.doesNotMatch(d, /NaN|undefined|-\d{2,}(?!\.?\d* 0Z)/, style)
  }
})

test('the name is marked for its own typeface', () => {
  const [line] = wordingLines('Given to {name}, [child of {parent}]', details, '2027-01-02')
  assert.deepEqual(line.parts, [{ text: 'Given to ', name: false }, { text: 'Asha Devi', name: true }, { text: ', child of Mina Devi', name: false }])
  assert.equal(line.text, 'Given to Asha Devi, child of Mina Devi')
  assert.equal(nameLook('allura', 'José D’Souza').family, 'Allura')
  assert.equal(nameLook('allura', 'आशा').family, null)
  assert.equal(nameLook('plain', 'Asha').weight, 700)
  // Certificates from before the choice keep the name as it was.
  assert.equal(inlineName('plain', 'Asha', 14), null)
  assert.equal(inlineName('vibes', 'आशा', 14), null)
  assert.deepEqual(inlineName('vibes', 'Asha', 20), { family: 'Great Vibes', points: 25 })
})

test('the logo keeps to sizes and places that fit', () => {
  const size = (type: 'TC' | 'Merit', given: object) => { const checked = checkDesign(type, given); return 'design' in checked ? checked.design.logoSize : checked.error }
  assert.equal(size('TC', { logoSize: 500 }), 72)
  assert.equal(size('Merit', { logoSize: 500, landscape: false }), 130)
  assert.equal(size('Merit', { logoSize: 1 }), 30)
  assert.ok('error' in checkDesign('Merit', { logoSize: 'x' }))
  assert.ok('error' in checkDesign('Merit', { logoPlace: 'moon' }))
  assert.ok('error' in checkDesign('TC', { logoPlace: 'foot' }))
  assert.ok('error' in checkDesign('Merit', { nameFont: 'Comic' }))
})
