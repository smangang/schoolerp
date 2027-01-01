/** Hex colours to OKLCH and back. In OKLCH a colour gets lighter or darker without turning into another one. */
export interface Lch { l: number; c: number; h: number }

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const channels = (hex: string) => [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255))

export function toLch(hex: string): Lch {
  const [r, g, b] = channels(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const d = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, d), h: Math.atan2(d, a) }
}

export function toHex({ l, c, h }: Lch): string {
  // Too strong a colour for the screen is made paler, not shifted.
  for (let chroma = c; ; chroma = Math.max(0, chroma - 0.004)) {
    const a = chroma * Math.cos(h), d = chroma * Math.sin(h)
    const x = (l + 0.3963377774 * a + 0.2158037573 * d) ** 3, y = (l - 0.1055613458 * a - 0.0638541728 * d) ** 3, z = (l - 0.0894841775 * a - 1.291485548 * d) ** 3
    const rgb = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z]
    if (chroma === 0 || rgb.every((v) => v > -0.0005 && v < 1.0005)) return `#${rgb.map((v) => Math.round(gamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`
  }
}

/** How well one colour stands out from another, from 1 to 21 (WCAG). Text needs 4.5. */
export function contrast(one: string, other: string): number {
  const [a, b] = [one, other].map((hex) => { const [r, g, b] = channels(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b }).sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

/** The colour itself if it stands out enough from all the others, or else the nearest darker or lighter one that does. */
export function readable(hex: string, on: string[], ratio: number, toward: 'darker' | 'lighter'): string {
  const fits = (one: string) => on.every((other) => contrast(one, other) >= ratio)
  if (fits(hex)) return hex
  const { l, c, h } = toLch(hex), step = toward === 'darker' ? -0.01 : 0.01
  for (let now = l + step; now > 0 && now < 1; now += step) {
    const one = toHex({ l: now, c, h })
    if (fits(one)) return one
  }
  return toward === 'darker' ? '#000000' : '#ffffff'
}
