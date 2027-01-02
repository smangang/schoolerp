import { ordinal, type CertificateDetails, type CertificateType } from './certificates.ts'
import { readable } from './colors.ts'
import { formatDate } from './dates.ts'

export const STYLES = {
  plain: { name: 'Plain', about: 'A letter with the school’s name at the top' },
  classic: { name: 'Classic frame', about: 'A double frame with rounded corners' },
  lines: { name: 'Fine lines', about: 'A woven border, as on banknotes' },
  ribbons: { name: 'Ribbons', about: 'Bands of colour over the upper corners' },
  laurel: { name: 'Laurel', about: 'A wreath behind the text and a medal' },
} as const
export type Style = keyof typeof STYLES

/** Typefaces for the student's name, in public/fonts. They differ much in how large their letters are, so each has a size of its own. */
export const NAME_FONTS = {
  vibes: { name: 'Great Vibes', file: 'great-vibes', size: 1.25 },
  pinyon: { name: 'Pinyon Script', file: 'pinyon-script', size: 1.2 },
  allura: { name: 'Allura', file: 'allura', size: 1.3 },
  parisienne: { name: 'Parisienne', file: 'parisienne', size: 1.1 },
  kaushan: { name: 'Kaushan Script', file: 'kaushan-script', size: 1 },
  plain: { name: 'Like the other text', file: null, size: 1 },
} as const
export type NameFont = keyof typeof NAME_FONTS

/** The typeface and size for a name. The cursive ones have only Western letters, so other names are printed like the rest of the text. */
export function nameLook(font: NameFont, name: string): { family: string | null; size: number; weight: 400 | 700 } {
  const { name: family, file, size } = NAME_FONTS[/^[\x20-\x7e\u00c0-\u00ff\u2019]*$/.test(name) ? font : 'plain']
  return file ? { family, size, weight: 400 } : { family: null, size: 1, weight: 700 }
}

/** A name within a sentence or a line. Only a cursive one is larger, so a plain one stays as it was before there was a choice. */
export function inlineName(font: NameFont, name: string, points: number): { family: string; points: number } | null {
  const { family, size } = nameLook(font, name)
  return family ? { family, points: points * size } : null
}

export const LOGO_PLACES = {
  beside: 'Next to the school’s name',
  above: 'Above the school’s name',
  left: 'At the left edge',
  right: 'At the right edge',
  foot: 'At the foot, between the signatures',
} as const
export type LogoPlace = keyof typeof LOGO_PLACES
/** In points. */
export const LOGO_SIZE = { least: 30, usual: 48 }, WATERMARK_SIZE = { least: 140, usual: 260, most: 440 }
/** Larger ones would push the text to a second sheet. */
export const largestLogo = (type: CertificateType, landscape: boolean) => (type === 'TC' ? 72 : landscape ? 100 : 130)

/** What the super admin sets for one kind of certificate. */
export interface Design {
  style: Style
  landscape: boolean
  /** Null is the school's colour. */
  main: string | null
  accent: string | null
  title: string
  /** With {placeholders}. Unused for a transfer certificate, whose lines are fixed. */
  wording: string
  centred: boolean
  /** How the student's name is written. */
  nameFont: NameFont
  logo: boolean
  logoPlace: LogoPlace
  logoSize: number
  /** The logo, large and pale, behind the text. */
  watermark: boolean
  watermarkSize: number
  photo: boolean
  /** Under the signatures, left to right. */
  signs: string[]
  /** A picture of the school's own in school-assets, in place of the style's frame. */
  background: string | null
}

/** Names that the wording can use, and whether the kind has them. */
export const PLACEHOLDERS: Record<CertificateType, string[]> = (() => {
  const all = ['name', 'parent', 'class', 'admission number', 'date of birth', 'issue date']
  return {
    TC: [], Bonafide: [...all, 'year', 'purpose'], Character: [...all, 'studies', 'are', 'conduct', 'purpose'], Provisional: [...all, 'exam', 'held', 'roll number', 'result'],
    Event: [...all, 'award', 'event', 'event date'], Merit: [...all, 'rank', 'score', 'year', 'class size'],
  }
})()

const base = { main: null, accent: null, nameFont: 'vibes' as NameFont, logo: true, logoPlace: 'beside' as LogoPlace, logoSize: LOGO_SIZE.usual, watermark: false, watermarkSize: WATERMARK_SIZE.usual, photo: false, background: null, landscape: false }
const SEAL_AND_HEAD = ['School seal', 'Principal']
export const DEFAULT_DESIGNS: Record<CertificateType, Design> = {
  TC: { ...base, style: 'plain', title: 'Transfer certificate', wording: '', centred: false, signs: ['Prepared by', 'Checked by', 'Principal, with school seal'] },
  Provisional: {
    ...base, style: 'lines', title: 'Provisional certificate', centred: false, signs: SEAL_AND_HEAD,
    wording: 'This is to certify that {name}[, child of {parent},] of {class}, with admission number {admission number}, has passed the {exam}[ held in {held}][, with roll number {roll number}][, and was placed in {result}].\nThis provisional certificate is valid until the board issues the original certificate.',
  },
  Character: {
    ...base, style: 'classic', title: 'Character certificate', centred: false, signs: SEAL_AND_HEAD,
    wording: 'This is to certify that {name}[, child of {parent},] {studies} {class}, with admission number {admission number}.\nTo the best of our knowledge, the student’s character and conduct {are} {conduct}.\n[This certificate is issued for {purpose}.]',
  },
  Bonafide: {
    ...base, style: 'plain', title: 'Bonafide certificate', centred: false, signs: SEAL_AND_HEAD,
    wording: 'This is to certify that {name}[, child of {parent},] is a bonafide student of this school, studying in {class}[ in the school year {year}]. The admission number is {admission number}[, and the date of birth in the school’s records is {date of birth}].\n[This certificate is issued for {purpose}.]',
  },
  Event: {
    ...base, style: 'ribbons', landscape: true, title: 'Certificate of achievement', centred: true, signs: ['Event in charge', 'Principal'],
    wording: 'This certificate is awarded to\n{name}\nof {class} for {award} in {event}[, held on {event date}].',
  },
  Merit: {
    ...base, style: 'laurel', landscape: true, title: 'Certificate of merit', centred: true, signs: ['Class teacher', 'Principal'],
    wording: 'This certificate is awarded to\n{name}\nof {class} for securing the {rank} rank in the class with {score}% in the school year {year}.',
  },
}

const HEX = /^#[0-9a-f]{6}$/, BACKGROUND = /^certificates\/[0-9a-f-]{36}\.(jpg|png)$/
export const MAX_TITLE = 60, MAX_WORDING = 1000, MAX_SIGN = 40, MAX_SIGNS = 3

/** What was sent, checked before it is saved. */
export function checkDesign(type: CertificateType, value: unknown): { error: string } | { design: Design } {
  const given = { ...DEFAULT_DESIGNS[type], ...(value && typeof value === 'object' ? value : {}) } as Record<keyof Design, unknown>
  const title = typeof given.title === 'string' ? given.title.trim() : '', wording = typeof given.wording === 'string' ? given.wording.trim().replace(/\r\n?/g, '\n') : ''
  const signs = (Array.isArray(given.signs) ? given.signs : []).filter((one): one is string => typeof one === 'string').map((one) => one.trim()).filter(Boolean)
  if (!Object.hasOwn(STYLES, String(given.style))) return { error: 'Choose a style.' }
  if (!title || title.length > MAX_TITLE) return { error: `Enter a title of up to ${MAX_TITLE} characters.` }
  if ([given.main, given.accent].some((color) => color !== null && !(typeof color === 'string' && HEX.test(color)))) return { error: 'Enter colours as codes such as #1d3c8f.' }
  if (!signs.length || signs.length > MAX_SIGNS || signs.some((one) => one.length > MAX_SIGN)) return { error: `Enter one to ${MAX_SIGNS} signatures of up to ${MAX_SIGN} characters.` }
  if (given.background !== null && !(typeof given.background === 'string' && BACKGROUND.test(given.background))) return { error: 'Choose the background picture again.' }
  if (!Object.hasOwn(NAME_FONTS, String(given.nameFont))) return { error: 'Choose a typeface for the name.' }
  if (!Object.hasOwn(LOGO_PLACES, String(given.logoPlace)) || ![given.logoSize, given.watermarkSize].every(Number.isFinite)) return { error: 'Choose the place and size of the logo.' }
  if (given.logo === true && given.logoPlace === 'foot' && signs.length === MAX_SIGNS) return { error: 'There is no place for the logo between three signatures. Take one away or move the logo.' }
  const landscape = type !== 'TC' && given.landscape === true, within = (size: unknown, least: number, most: number) => Math.round(Math.min(most, Math.max(least, Number(size))))
  if (type !== 'TC') {
    const problem = wordingProblem(type, wording)
    if (problem) return { error: problem }
  }
  return {
    design: {
      style: given.style as Style, landscape, main: given.main as string | null, accent: given.accent as string | null, title, wording: type === 'TC' ? '' : wording,
      centred: given.centred === true, nameFont: given.nameFont as NameFont,
      logo: given.logo === true, logoPlace: given.logoPlace as LogoPlace, logoSize: within(given.logoSize, LOGO_SIZE.least, largestLogo(type, landscape)),
      watermark: given.watermark === true, watermarkSize: within(given.watermarkSize, WATERMARK_SIZE.least, WATERMARK_SIZE.most), photo: type !== 'TC' && given.photo === true, signs, background: given.background as string | null,
    },
  }
}

/** A stored design. Whatever it lacks comes from the portal's own. */
export function readDesign(type: CertificateType, stored: unknown): Design {
  const checked = checkDesign(type, stored)
  return 'design' in checked ? checked.design : DEFAULT_DESIGNS[type]
}

const NAMED = /\{([^{}]*)\}/g
export function wordingProblem(type: CertificateType, wording: string): string | null {
  if (!wording || wording.length > MAX_WORDING) return `Enter a wording of up to ${MAX_WORDING} characters.`
  for (const [whole, name] of wording.matchAll(NAMED)) if (!PLACEHOLDERS[type].includes(name)) return `The portal does not know ${whole}. Choose from the list below the wording.`
  if (/[{}]/.test(wording.replace(NAMED, ''))) return 'A { or } stands alone. Write names as {name}.'
  if (!wording.includes('{name}')) return 'The wording needs {name}.'
  // Brackets may not lie within each other.
  if (/[[\]]/.test(wording.replace(/\[[^[\]]*\]/g, ''))) return 'A [ or ] stands alone. Write optional parts as [for {purpose}].'
  return null
}

function values({ fields, ...details }: CertificateDetails, issued: string): Record<string, string> {
  const day = (date: string | null | undefined) => (date ? formatDate(date) : '')
  return {
    name: details.name, parent: details.guardian ?? '', class: details.class_name, 'admission number': details.admission_no, 'date of birth': day(details.dob), 'issue date': day(issued), year: details.year ?? '',
    studies: details.studying ? 'is studying at this school, in' : 'studied at this school, last in', are: details.studying ? 'are' : 'were', conduct: fields.conduct ?? '', purpose: fields.purpose ?? '',
    exam: fields.exam ?? '', held: fields.held ?? '', 'roll number': fields.roll ?? '', result: fields.result ?? '', award: fields.award ?? '', event: fields.event ?? '', 'event date': day(fields.event_date),
    rank: fields.rank ? ordinal(Number(fields.rank)) : '', score: fields.score ?? '', 'class size': fields.class_size ?? '',
  }
}

/** The paragraphs as printed. A part in [brackets] is left out when nothing is known for it. A paragraph with only the name is printed large. */
export function wordingLines(wording: string, details: CertificateDetails, issued: string): { text: string; large: boolean; parts: { text: string; name: boolean }[] }[] {
  const known = values(details, issued)
  // The name is marked, because it is printed in a typeface of its own.
  const fill = (text: string) => text.replace(NAMED, (_, name: string) => (name === 'name' ? `\u0001${known.name}\u0001` : (known[name] ?? '')))
  return wording.split('\n').map((line) => ({
    large: line.trim() === '{name}',
    text: fill(line.replace(/\[([^[\]]*)\]/g, (_, part: string) => ([...part.matchAll(NAMED)].every(([, name]) => known[name]) ? part : ''))).replace(/ {2,}/g, ' ').trim(),
  })).map(({ large, text }) => ({ large, text: text.replaceAll('\u0001', ''), parts: text.split('\u0001').map((part, i) => ({ text: part, name: i % 2 === 1 })).filter((part) => part.text) })).filter(({ text }) => text)
}

export interface Shape { d: string; fill?: string; stroke?: string; width?: number; opacity?: number }
export const PAPER = { width: 595, height: 842 }
export const paperSize = ({ landscape }: Pick<Design, 'landscape'>) => (landscape ? { width: PAPER.height, height: PAPER.width } : PAPER)
/** From the edge of the paper to the text, in points. */
export const MARGINS: Record<Style, { x: number; y: number }> = { plain: { x: 48, y: 34 }, classic: { x: 54, y: 46 }, lines: { x: 58, y: 50 }, ribbons: { x: 56, y: 46 }, laurel: { x: 56, y: 46 } }

/** Sizes of the text in points. Centred designs are for awards, with large letters in the middle of the sheet. */
export const textSizes = ({ centred, landscape }: Pick<Design, 'centred' | 'landscape'>) =>
  (centred ? { title: landscape ? 36 : 32, name: landscape ? 34 : 30, body: 17, gap: 8 } : { title: 22, name: 28, body: 14, gap: 16 })
/** How much larger a name is within a sentence. */
export const INLINE = 1.3
/** From the margin to the logo at an edge, where ribbons cover the corners. */
export const RIBBON = 44
/** A seal is stamped. Everyone else signs on a line. */
export const needsLine = (sign: string) => !/seal$/i.test(sign) || sign.startsWith('Principal')

/** Colours that can be read on white paper, with the school's own where the design has none. */
export const designColors = ({ main, accent }: Pick<Design, 'main' | 'accent'>, school: { main: string; accent: string }) =>
  ({ main: readable(main ?? school.main, ['#ffffff'], 4.5, 'darker'), accent: accent ?? school.accent })

const at = (n: number) => Math.round(n * 100) / 100
const path = (points: [number, number][], close = false) => `M${points.map(([x, y]) => `${at(x)} ${at(y)}`).join('L')}${close ? 'Z' : ''}`
const box = (w: number, h: number, edge: number) => path([[edge, edge], [w - edge, edge], [w - edge, h - edge], [edge, h - edge]], true)
/** An ellipse as a path, which both the page and the PDF can draw. */
const round = (x: number, y: number, r: number) => `M${at(x - r)} ${at(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`

function star(x: number, y: number, r: number): string {
  return path(Array.from({ length: 10 }, (_, i) => {
    const turn = (i * Math.PI) / 5 - Math.PI / 2, far = i % 2 ? r * 0.42 : r
    return [x + Math.cos(turn) * far, y + Math.sin(turn) * far]
  }), true)
}

/** Two branches that open at the top. */
function wreath(x: number, y: number, r: number): string {
  const leaves: string[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const turn = Math.PI / 2 - side * (0.12 + i * 0.2), long = r * 0.27 * (1 - i * 0.025)
      const px = x + Math.cos(turn) * r, py = y + Math.sin(turn) * r
      for (const lean of [0.55, -0.55]) {
        const dir = turn - side * (Math.PI / 2 - lean), ex = px + Math.cos(dir) * long, ey = py + Math.sin(dir) * long
        const mx = (px + ex) / 2, my = (py + ey) / 2, nx = -Math.sin(dir) * long * 0.32, ny = Math.cos(dir) * long * 0.32
        leaves.push(`M${at(px)} ${at(py)}Q${at(mx + nx)} ${at(my + ny)} ${at(ex)} ${at(ey)}Q${at(mx - nx)} ${at(my - ny)} ${at(px)} ${at(py)}Z`)
      }
    }
  }
  return leaves.join('')
}

/** The woven border: waves that run around the paper and cross each other. */
function woven(w: number, h: number, edge: number, swing: number, phase: number): string {
  const side = (length: number, place: (along: number, off: number) => [number, number]) => {
    const waves = Math.round(length / 34), steps = Math.round(length / 4)
    return path(Array.from({ length: steps + 1 }, (_, i) => place((i / steps) * length, Math.sin((i / steps) * waves * 2 * Math.PI + phase) * swing)))
  }
  const long = w - 2 * edge, tall = h - 2 * edge
  return side(long, (along, off) => [edge + along, edge + off]) + side(long, (along, off) => [edge + along, h - edge + off])
    + side(tall, (along, off) => [edge + off, edge + along]) + side(tall, (along, off) => [w - edge + off, edge + along])
}

/** What is drawn behind the text, in points. The preview and the PDF draw the same. */
export function frame(design: Pick<Design, 'style' | 'landscape' | 'signs'> & Partial<Pick<Design, 'logo' | 'logoPlace'>>, { main, accent }: { main: string; accent: string }): Shape[] {
  const { width: w, height: h } = paperSize(design)
  if (design.style === 'classic') {
    const e = 27, r = 18
    const notched = `M${e + r} ${e}H${w - e - r}A${r} ${r} 0 0 0 ${w - e} ${e + r}V${h - e - r}A${r} ${r} 0 0 0 ${w - e - r} ${h - e}H${e + r}A${r} ${r} 0 0 0 ${e} ${h - e - r}V${e + r}A${r} ${r} 0 0 0 ${e + r} ${e}Z`
    return [{ d: box(w, h, 18), stroke: main, width: 3 }, { d: notched, stroke: accent, width: 1.5 },
      { d: [[e + 3, e + 3], [w - e - 3, e + 3], [e + 3, h - e - 3], [w - e - 3, h - e - 3]].map(([x, y]) => round(x, y, 3.5)).join(''), fill: main }]
  }
  if (design.style === 'lines') {
    const edge = 28
    return [
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ d: woven(w, h, edge, i % 2 ? 8 : 5, (i * Math.PI) / 3), stroke: i % 2 ? accent : main, width: 0.6 })),
      { d: box(w, h, 16) + box(w, h, 40), stroke: main, width: 1 },
      { d: [[edge, edge], [w - edge, edge], [edge, h - edge], [w - edge, h - edge]].map(([x, y]) => box2(x, y, 12)).join(''), fill: '#ffffff', stroke: main, width: 1 },
      { d: [[edge, edge], [w - edge, edge], [edge, h - edge], [w - edge, h - edge]].map(([x, y]) => star(x, y, 8)).join(''), fill: accent },
    ]
  }
  if (design.style === 'ribbons') {
    const corner = (from: number, to: number, flip: boolean) => {
      const turn = ([x, y]: [number, number]): [number, number] => (flip ? [w - x, y] : [x, y])
      return path(([[from, 0], [to, 0], [0, to], [0, from]] as [number, number][]).map(turn), true)
    }
    const both = (from: number, to: number) => corner(from, to, false) + corner(from, to, true)
    return [{ d: box(w, h, 22), stroke: main, width: 1 }, { d: both(0, 168), fill: '#ffffff' }, { d: both(0, 96), fill: main }, { d: both(103, 117), fill: accent }, { d: both(124, 130), fill: main }]
  }
  if (design.style === 'laurel') {
    const size = Math.min(w, h) * 0.34, x = w / 2, y = h - 84
    return [
      { d: box(w, h, 18), stroke: main, width: 2 }, { d: box(w, h, 24), stroke: accent, width: 1 },
      { d: wreath(w / 2, h / 2 + 6, size), fill: accent, opacity: 0.2 },
      // Between two signatures. A third one or the logo needs the place.
      ...(design.signs.length < 3 && !(design.logo && design.logoPlace === 'foot') ? [
        { d: path([[x - 15, y + 8], [x - 21, y + 50], [x - 10, y + 42], [x - 2, y + 50], [x, y + 12]], true) + path([[x + 15, y + 8], [x + 21, y + 50], [x + 10, y + 42], [x + 2, y + 50], [x, y + 12]], true), fill: main },
        { d: path(Array.from({ length: 48 }, (_, i) => { const far = i % 2 ? 25 : 28, turn = (i * Math.PI) / 24; return [x + Math.cos(turn) * far, y + Math.sin(turn) * far] }), true), fill: accent },
        { d: round(x, y, 20), fill: main }, { d: star(x, y, 13), fill: '#ffffff' },
      ] : []),
    ]
  }
  return []
}
const box2 = (x: number, y: number, r: number) => path([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]], true)

/** An example of each kind, for the preview. */
export const SAMPLE: Record<CertificateType, CertificateDetails> = (() => {
  const child = { name: 'Asha Devi', admission_no: '2027/001', class_name: 'Class 5 A', guardian: 'Mina Devi', dob: '2016-05-31', year: '2026-2027', studying: true }
  return {
    TC: { ...child, fields: { father: 'Mohan Singh', mother: 'Mina Devi', nationality: 'Indian', last_class: 'Class 5 A', subjects: 'English, Hindi, Mathematics, Science', dues: 'All paid', conduct: 'Good', applied: '2027-03-25', left: '2027-03-31', reason: 'Family moving to another place' } },
    Provisional: { ...child, class_name: 'Class 10 A', fields: { exam: 'High School Leaving Certificate Examination', held: 'March 2027', roll: '12345', result: 'first division' } },
    Character: { ...child, fields: { conduct: 'very good', purpose: 'admission to another school' } },
    Bonafide: { ...child, fields: { purpose: 'a bank account' } },
    Event: { ...child, fields: { event: 'the inter-class quiz', award: 'first place', event_date: '2027-01-26' } },
    Merit: { ...child, fields: { rank: '1', score: '94.5', class_size: '38' } },
  }
})()
export const SAMPLE_DATE = '2027-04-02'
