import { randomUUID } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { mobileEmail, studentEmail } from './sign-in.ts'

/** The people who can sign in, by the names that load_demo knows them by. No mail or call reaches any of them. */
export const DEMO_ACCOUNTS: { key: string; email: string }[] = [
  ...[1, 2, 3, 4, 5].map((n) => ({ key: `teacher${n}`, email: `teacher${n}@demo.invalid` })),
  { key: 'office', email: 'office@demo.invalid' },
  { key: 'hr', email: 'hr@demo.invalid' },
  ...[1, 2, 3, 4].map((n) => ({ key: `parent${n}`, email: mobileEmail(`100000000${n}`) })),
  ...[1, 2].map((n) => ({ key: `student${n}`, email: studentEmail(`DEMO-00${n}`) })),
]

type Color = [number, number, number]
type Paint = (x: number, y: number) => Color

const crc = (bytes: Uint8Array) => {
  let value = -1
  for (const byte of bytes) {
    value ^= byte
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1
  }
  return ~value >>> 0
}

/** A PNG file. `paint` gives the colour at a place from 0 to 1 across and down. */
function png(width: number, height: number, paint: Paint): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0, at = 0; y < height; y++) {
    at++
    for (let x = 0; x < width; x++) for (const part of paint(x / width, y / height)) rows[at++] = part
  }
  const chunk = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data]), frame = Buffer.alloc(body.length + 8)
    frame.writeUInt32BE(data.length, 0)
    body.copy(frame, 4)
    frame.writeUInt32BE(crc(body), body.length + 4)
    return frame
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 2], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const CLOTHES: Color[] = [[38, 84, 124], [140, 52, 64], [44, 110, 80], [120, 84, 30], [88, 64, 130]]
const within = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1

/** A drawn head and shoulders. Plainly not a photo of anyone. */
export const personPicture = (n: number) => png(300, 375, (x, y) => {
  if (within(x, y, 0.5, 0.36, 0.17, 0.17)) return [188, 138, 104]
  if (within(x, y, 0.5, 0.32, 0.2, 0.19)) return [44, 34, 32]
  return within(x, y, 0.5, 0.98, 0.38, 0.38) ? CLOTHES[n % CLOTHES.length] : [214, 226, 234]
})

/** Hills, a school house and the sun. */
export const viewPicture = (n: number) => png(960, 640, (x, y) => {
  const house = x > 0.3 && x < 0.7
  if (house && y > 0.5 && y < 0.75) return Math.floor(x * 30) % 3 === 1 && y > 0.56 && y < 0.66 ? [70, 96, 120] : [236, 222, 196]
  if (y > 0.38 && y <= 0.5 && Math.abs(x - 0.5) < (y - 0.38) * 2) return CLOTHES[(n + 1) % CLOTHES.length]
  if (y > 0.72) return [104, 146, 84]
  if (y > 0.5 + 0.1 * Math.sin(x * 7 + n * 2)) return [122, 160, 132]
  return within(x, y, 0.15 + (n % 4) * 0.22, 0.18, 0.05, 0.075) ? [250, 214, 110] : [176 - n * 6, 208, 232]
})

/** A sheet with lines, for bills and documents. */
const pagePicture = () => png(420, 594, (x, y) => {
  if (x < 0.1 || x > 0.9 || y < 0.08 || y > 0.9) return [255, 255, 255]
  if (y < 0.13) return x < 0.55 ? [60, 60, 70] : [255, 255, 255]
  return y > 0.18 && Math.floor(y * 50) % 2 === 0 && x < 0.9 - (Math.floor(y * 50) % 3) * 0.1 ? [176, 180, 188] : [255, 255, 255]
})

const logoPicture = () => png(320, 320, (x, y) => {
  if (!within(x, y, 0.5, 0.5, 0.49, 0.49)) return [255, 255, 255]
  if (!within(x, y, 0.5, 0.5, 0.43, 0.43)) return [214, 168, 60]
  return Math.abs(x - 0.5) > 0.015 && Math.abs(x - 0.5) < 0.27 && y > 0.36 + Math.abs(x - 0.5) * 0.2 && y < 0.62 + Math.abs(x - 0.5) * 0.2 ? [255, 255, 255] : [30, 72, 110]
})

export interface DemoFile { bucket: string; path: string; bytes: Buffer }

/** The pictures, and what load_demo has to know about them. */
export function demoFiles() {
  const files: DemoFile[] = []
  const add = (bucket: string, folder: string, name: string, bytes: Buffer) => {
    const path = `${folder}/${name}.png`
    files.push({ bucket, path, bytes })
    return path
  }
  const record = (bucket: string, bytes: Buffer) => {
    const id = randomUUID()
    return { id, path: add(bucket, id, randomUUID(), bytes) }
  }
  const asset = (bytes: Buffer) => add('school-assets', 'demo', randomUUID(), bytes)
  const students = Array.from({ length: 8 }, (_, n) => record('students', personPicture(n)))
  const admission = randomUUID(), page = pagePicture()
  const documents = [{ key: 'birth_certificate', bytes: page }, { key: 'photo', bytes: personPicture(9) }]
    .map(({ key, bytes }) => ({ key, path: add('admissions', admission, key, bytes), size: bytes.length }))
  const known = {
    students, expense: record('expenses', page), homework: record('homework', viewPicture(5)), admission: { id: admission, documents },
    gallery: [1, 2, 3, 4].map((n) => asset(viewPicture(n))), banner: asset(viewPicture(0)), logo: asset(logoPicture()), principal: asset(personPicture(3)),
    staff: { photo: add('staff', 'demo', randomUUID(), personPicture(6)), degree: add('staff', 'demo', `certificate-${randomUUID()}`, page), licence: add('staff', 'demo', randomUUID(), page), letter: add('staff', 'demo', `letter-${randomUUID()}`, page) },
  }
  return { files, known: { ...known, all: files.map(({ bucket, path }) => `${bucket}/${path}`) } }
}

/** "homework/a/b.png" and others as the paths of each bucket. */
export function byBucket(files: string[]): Map<string, string[]> {
  const buckets = new Map<string, string[]>()
  for (const file of files) {
    const cut = file.indexOf('/'), bucket = file.slice(0, cut)
    buckets.set(bucket, [...(buckets.get(bucket) ?? []), file.slice(cut + 1)])
  }
  return buckets
}
