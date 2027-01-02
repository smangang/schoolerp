/** What is kept with a certificate or chosen for new ones, by the title under the line. */
export type Signatures = Record<string, { path: string; name: string | null }>

/** "Principal, with school seal" is signed by the principal. */
export const signKey = (sign: string) => sign.split(',')[0].trim().toLowerCase()
export const signTitle = (key: string) => key.charAt(0).toUpperCase() + key.slice(1)
/** Another person in every class, so one picture cannot be right. */
export const MANY_PEOPLE = ['class teacher']

/** Everyone who signs in these designs, the principal first. */
export function signKeys(signs: string[][]): string[] {
  const keys = [...new Set(signs.flat().map(signKey))].filter((key) => key && !MANY_PEOPLE.includes(key))
  return keys.sort((a, b) => Number(b === 'principal') - Number(a === 'principal') || a.localeCompare(b))
}

export function readSignatures(stored: unknown): Signatures | null {
  if (!stored || typeof stored !== 'object') return null
  const good = Object.entries(stored).flatMap(([key, value]) => (value && typeof value.path === 'string' ? [[key, { path: value.path, name: typeof value.name === 'string' ? value.name : null }] as const] : []))
  return good.length ? Object.fromEntries(good) : null
}

/** The place for a signature picture, in points. */
export const SIGNATURE = { width: 140, height: 44 }

/** The width and height written in a PNG file. */
export function pngSize(data: Uint8Array): { width: number; height: number } {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

interface Pixels { data: Uint8ClampedArray; width: number; height: number }
const bright = (data: Uint8ClampedArray, i: number) => (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000

/** How bright the paper is around each point. A photo is darker on one side, so one value for all of it would leave a shadow. */
function paperLevel({ data, width, height }: Pixels): (x: number, y: number) => number {
  const cell = Math.max(8, Math.ceil(Math.max(width, height) / 16)), across = Math.ceil(width / cell), down = Math.ceil(height / cell)
  const top = (from: number[]) => from.sort((a, b) => a - b)[Math.floor(from.length * 0.9)] ?? 255
  const levels = Array.from({ length: across * down }, (_, n) => {
    const left = (n % across) * cell, up = Math.floor(n / across) * cell, seen: number[] = []
    for (let y = up; y < Math.min(up + cell, height); y += 2) for (let x = left; x < Math.min(left + cell, width); x += 2) seen.push(bright(data, (y * width + x) * 4))
    return top(seen)
  })
  const least = top([...levels]) * 0.6
  const at = (x: number, y: number) => Math.max(least, levels[Math.min(down - 1, Math.max(0, y)) * across + Math.min(across - 1, Math.max(0, x))])
  return (x, y) => {
    const fx = x / cell - 0.5, fy = y / cell - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0
    return (at(x0, y0) * (1 - dx) + at(x0 + 1, y0) * dx) * (1 - dy) + (at(x0, y0 + 1) * (1 - dx) + at(x0 + 1, y0 + 1) * dx) * dy
  }
}

/** Takes the paper away from a photo of a signature and finds the part with ink. Null when there is no ink, or far too much of it. */
export function inkOnly(image: Pixels): { data: Uint8ClampedArray<ArrayBuffer>; box: { x: number; y: number; width: number; height: number } } | null {
  const { width, height } = image, data = new Uint8ClampedArray(image.data), count = width * height
  let clear = 0
  for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++
  // Already cut out by another program when a good part of it is empty.
  if (clear < count * 0.1) {
    const paper = paperLevel(image)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, level = paper(x, y), ink = Math.min(1, Math.max(0, ((level - bright(data, i)) / level - 0.18) / 0.3))
      // The colour of the ink alone, without the paper that shines through at its edge.
      if (ink) for (let c = i; c < i + 3; c++) data[c] = (data[c] - (1 - ink) * level) / ink
      data[i + 3] = ink * 255
    }
  }
  const rows = new Uint32Array(height), columns = new Uint32Array(width)
  let all = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 100) { rows[y]++; columns[x]++; all++ }
  // One dot in a row is dust.
  const ends = (line: Uint32Array) => [line.findIndex((n) => n > 1), line.findLastIndex((n) => n > 1)]
  const [up, low] = ends(rows), [left, right] = ends(columns)
  if (up < 0 || left < 0 || low - up < 4 || right - left < 8 || all > count * 0.5) return null
  return { data, box: { x: left, y: up, width: right - left + 1, height: low - up + 1 } }
}
