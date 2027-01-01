import { contrast, readable, toHex, toLch } from './colors.ts'

/** Main, menu bar, page, text, highlight. Only the first is needed. */
export type Palette = [string, ...(string | null)[]]
export const COLOR_ROLES = [
  { label: 'Main colour', hint: 'Buttons, links and whatever is selected.' },
  { label: 'Menu bar', hint: 'The bar at the top, the foot of the website and large panels.' },
  { label: 'Page', hint: 'Behind everything. Best very light.' },
  { label: 'Text', hint: 'Best very dark.' },
  { label: 'Highlight', hint: 'Warnings and the news strip on the website.' },
]

export const SCHEMES: Record<string, { name: string; colors: Palette }> = {
  cobalt: { name: 'Cobalt', colors: ['#1d3c8f', '#1d3c8f', '#f3f6fb', '#14203f', '#f6c637'] },
  sky: { name: 'Sky', colors: ['#0b65a3', '#0d4a75', '#f2f7fb', '#10283a', '#ffc94d'] },
  teal: { name: 'Teal', colors: ['#0b6670', '#0a525a', '#f1f7f7', '#102b2f', '#f5b83d'] },
  forest: { name: 'Forest', colors: ['#1f6b3a', '#17522c', '#f3f7f3', '#15291b', '#f2b632'] },
  maroon: { name: 'Maroon', colors: ['#8a2237', '#701a2c', '#faf5f5', '#331419', '#ebb94a'] },
  plum: { name: 'Plum', colors: ['#64318c', '#4f2570', '#f7f5fa', '#26163a', '#f3c13a'] },
  saffron: { name: 'Saffron', colors: ['#a8470b', '#8a3909', '#fbf7f2', '#33200f', '#ffd05c'] },
  graphite: { name: 'Graphite', colors: ['#3b4a5e', '#2c3848', '#f5f6f8', '#1b232e', '#f6b93b'] },
}
export const DEFAULT_SCHEME = 'cobalt'
export const CUSTOM = 'custom'

const HEX = /^#[0-9a-f]{6}$/
/** A colour as typed: with or without #, short or long, in any case. Null if it is not one. */
export function readHex(text: string): string | null {
  const hex = `#${text.trim().replace(/^#/, '').toLowerCase()}`
  if (HEX.test(hex)) return hex
  return /^#[0-9a-f]{3}$/.test(hex) ? `#${[...hex.slice(1)].map((one) => one + one).join('')}` : null
}

/** What is stored or sent, checked. It ends up in a stylesheet, so nothing but hex codes passes. */
export function readPalette(value: unknown): Palette | null {
  if (!Array.isArray(value) || value.length !== COLOR_ROLES.length) return null
  const ok = value.every((one, i) => (one === null ? i > 0 : typeof one === 'string' && HEX.test(one)))
  return ok ? (value as Palette) : null
}

const NAMES = ['background', 'foreground', 'card', 'muted', 'muted-foreground', 'border', 'input', 'primary', 'primary-foreground', 'bar', 'bar-foreground', 'ring', 'destructive', 'open', 'wait', 'closed', 'on-status', 'signal', 'signal-foreground'] as const
export type Tokens = Record<(typeof NAMES)[number], string>
const TEXT = 4.5, WHITE = '#ffffff'

/** A surface with the text on it: white or dark, whichever reads better. A colour in between that suits neither is darkened. */
function surface(hex: string, dark: string): [string, string] {
  const text = contrast(hex, WHITE) >= TEXT ? WHITE : contrast(hex, dark) >= TEXT ? dark : null
  return text ? [hex, text] : [readable(hex, [WHITE], TEXT, 'darker'), WHITE]
}

/** Every colour of the portal in light and in dark mode. Text is readable in both, whatever was chosen. */
export function makeTheme([main, bar, page, text, highlight]: Palette): { light: Tokens; dark: Tokens } {
  const { h: hue, c: strength } = toLch(main), tint = (l: number, c: number, h = hue) => toHex({ l, c: Math.min(c, strength), h })
  const own = page ? toLch(page) : null
  const background = !own ? tint(0.973, 0.008) : own.l >= 0.93 ? page! : toHex({ ...own, l: 0.93, c: Math.min(own.c, 0.05) })
  const base = own ?? { l: 0, c: Math.min(0.008, strength), h: hue }
  const shade = (l: number, c: number) => toHex({ l, c: Math.min(c, base.c * 2.5), h: base.h })
  const muted = toHex({ ...toLch(background), l: toLch(background).l - 0.035 })
  const pages = [background, WHITE, muted]
  const foreground = readable(text ?? tint(0.25, 0.06), pages, 7, 'darker')
  const primary = readable(main, pages, TEXT, 'darker')
  const [barColor, barText] = surface(bar ?? primary, foreground)
  const [signal, signalText] = surface(highlight ?? '#f6c637', foreground)
  const status = (hex: string) => readable(hex, pages, TEXT, 'darker')
  const red = status('#a8261d')
  const light: Tokens = {
    background, foreground, card: WHITE, muted, 'muted-foreground': readable(toHex({ ...toLch(foreground), l: 0.47 }), pages, TEXT, 'darker'),
    border: shade(0.87, 0.026), input: readable(shade(0.65, 0.05), [WHITE], 3, 'darker'), primary, 'primary-foreground': WHITE, bar: barColor, 'bar-foreground': barText, ring: primary,
    destructive: red, open: status('#0f6b42'), wait: status('#8a5200'), closed: red, 'on-status': WHITE, signal, 'signal-foreground': signalText,
  }

  const night = (l: number, c: number) => toHex({ l, c: Math.min(c, strength), h: hue })
  const dark = night(0.185, 0.02), card = night(0.235, 0.024), raised = night(0.295, 0.03), nights = [dark, card, raised]
  const glow = (hex: string) => readable(hex, nights, TEXT, 'lighter')
  const barLch = toLch(barColor), lit = glow(main), rose = glow('#f0857c')
  return {
    light,
    dark: {
      background: dark, foreground: night(0.94, 0.012), card, muted: raised, 'muted-foreground': readable(night(0.75, 0.025), nights, TEXT, 'lighter'),
      border: night(0.36, 0.03), input: readable(night(0.58, 0.04), [card], 3, 'lighter'), primary: lit, 'primary-foreground': readable(night(0.2, 0.03), [lit], TEXT, 'darker'),
      bar: toHex({ ...barLch, l: Math.min(barLch.l, 0.34), c: Math.min(barLch.c, 0.13) }), 'bar-foreground': WHITE, ring: lit,
      destructive: rose, open: glow('#5cc690'), wait: glow('#e5ad4e'), closed: rose, 'on-status': night(0.17, 0.02), signal, 'signal-foreground': signalText,
    },
  }
}

/** Which chosen colours are shown a little differently, because text would be hard to read otherwise. */
export function changedColors(palette: Palette): number[] {
  const { light } = makeTheme(palette)
  return [light.primary, light.bar, light.background, light.foreground, light.signal].flatMap((shown, i) => (palette[i] && palette[i] !== shown ? [i] : []))
}

export const pickPalette = (scheme: string, custom: unknown): Palette => (scheme === CUSTOM ? readPalette(custom) : SCHEMES[scheme]?.colors) ?? SCHEMES[DEFAULT_SCHEME].colors

export const cssVariables = (tokens: Tokens) => Object.fromEntries(NAMES.map((name) => [`--${name}`, tokens[name]]))

/** Colours that tell the parts of a chart apart, in this order, also for people who see fewer colours. They stay the same in every
 *  scheme, because eight that fit the school's own colour would look alike. Checked on the light and dark cards of all schemes. */
export const CHART_COLORS = {
  light: { 1: '#257de0', 2: '#f47230', 3: '#00b894', 4: '#f2a600', 5: '#ee7fac', 6: '#008a17', quiet: '#8d96a8' },
  dark: { 1: '#338ced', 2: '#e76624', 3: '#00a888', 4: '#d28e05', 5: '#e24d8b', 6: '#0aac23', quiet: '#7f889b' },
}

/** Without a choice of the person, the device decides between light and dark. Paper is always light. */
export function themeCss(palette: Palette): string {
  const { light, dark } = makeTheme(palette)
  const rule = (tokens: Tokens, scheme: 'light' | 'dark') => `{${[...Object.entries(cssVariables(tokens)), ...Object.entries(CHART_COLORS[scheme]).map(([name, value]) => [`--chart-${name}`, value])].map(([name, value]) => `${name}:${value}`).join(';')};color-scheme:${scheme}}`
  // "html:root" outranks the colours in globals.css, whichever of the two comes first.
  return `html:root${rule(light, 'light')}@media screen{html:root[data-mode=dark]${rule(dark, 'dark')}}@media screen and (prefers-color-scheme:dark){html:root:not([data-mode])${rule(dark, 'dark')}}`
}
