import { money } from './fees.ts'

export type Unit = 'money' | 'percent' | 'number'
/** 1 to 6 tell things apart, always in this order. The named ones are the school's colour and the colours of good, waiting and bad. */
export type Tone = 1 | 2 | 3 | 4 | 5 | 6 | 'main' | 'open' | 'wait' | 'closed' | 'quiet'
export interface Part { name: string; value: number; tone?: Tone }
interface Base { title: string; note?: string; unit: Unit }
export type Chart = Base & (
  | { kind: 'columns' | 'line'; labels: string[]; series: { name: string; tone: Tone; values: (number | null)[] }[] }
  | { kind: 'donut'; parts: Part[] }
  | { kind: 'bars'; rows: Part[]; /** What a full bar stands for. The largest value when left out. */ most?: number }
)

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
const fine = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
export const showValue = (value: number, unit: Unit) => (unit === 'money' ? (value < 0 ? `−${money(-value)}` : money(value)) : `${whole.format(value)}${unit === 'percent' ? '%' : ''}`)

/** Short enough for an axis: ₹2.5 L for 2,50,000. */
export function shortValue(value: number, unit: Unit): string {
  const sign = unit === 'money' ? '₹' : '', size = Math.abs(value)
  for (const [step, name] of [[1e7, ' Cr'], [1e5, ' L'], [1e3, 'K']] as const) {
    if (size >= step && (step > 1e3 || size >= 1e4)) return `${sign}${(step > 1e3 ? fine : whole).format(value / step)}${name}`
  }
  return unit === 'percent' ? `${whole.format(value)}%` : `${sign}${whole.format(value)}`
}

/** Round numbers for the axis, from the lowest to the highest. A line may start above 0, and columns never do. */
export function axis(values: number[], unit: Unit, fromZero = true): number[] {
  const top = Math.max(...values, 0), bottom = fromZero || !values.length ? 0 : Math.min(...values)
  const range = top - bottom || top || 1, rough = range / 4, power = 10 ** Math.floor(Math.log10(rough))
  let step = ([1, 2, 2.5, 5, 10].find((n) => n * power >= rough * 0.999) ?? 10) * power
  // Nobody counts half a student.
  if (unit === 'number') step = Math.max(1, Math.ceil(step))
  const round = (n: number) => Math.round(n * 1e6) / 1e6
  const ticks: number[] = [], first = Math.floor(bottom / step)
  // When every value is the same round number, the axis still needs room below it.
  for (let n = first > 0 && first * step >= top ? first - 1 : first; ; n++) {
    ticks.push(round(n * step))
    if (n * step >= top - step * 1e-6 && ticks.length > 1) break
  }
  return unit === 'percent' && top <= 100 ? [...new Set(ticks.map((n) => Math.min(n, 100)))] : ticks
}

const MOST_PARTS = 6
/** The parts of a pie, largest first and each with its colour. What does not fit is added up as the last one. */
export function pieParts(parts: Part[]): Required<Part>[] {
  const own = parts.some(({ tone }) => tone)
  const shown = parts.filter(({ value }) => value > 0)
  // Parts that bring their own colours, such as present and absent, have an order of their own.
  if (!own) shown.sort((a, b) => b.value - a.value)
  const rest = shown.length > MOST_PARTS ? shown.splice(MOST_PARTS - 1) : []
  if (rest.length) shown.push({ name: 'Everything else', value: Math.round(rest.reduce((all, { value }) => all + value * 100, 0)) / 100, tone: 'quiet' })
  return shown.map((part, i) => ({ ...part, tone: part.tone ?? ((i + 1) as Tone) }))
}

export const share = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 1000) / 10 : 0)

/** The outline of one part of a pie with a hole, from and to as fractions of the circle that starts at the top. */
export function ring(from: number, to: number, size: number, width: number): string {
  const middle = size / 2, inner = middle - width
  const at = (turn: number, radius: number) => `${(middle + radius * Math.sin(turn * 2 * Math.PI)).toFixed(3)} ${(middle - radius * Math.cos(turn * 2 * Math.PI)).toFixed(3)}`
  // An arc that ends where it starts is not drawn at all, so a whole circle is made of two halves.
  if (to - from > 0.9999) return `${ring(0, 0.5, size, width)} ${ring(0.5, 0.99989, size, width)}`
  const large = to - from > 0.5 ? 1 : 0
  return `M ${at(from, middle)} A ${middle} ${middle} 0 ${large} 1 ${at(to, middle)} L ${at(to, inner)} A ${inner} ${inner} 0 ${large} 0 ${at(from, inner)} Z`
}

/** Which labels fit below a chart: evenly spread, and always the last one. */
export function shownLabels(count: number, most: number): Set<number> {
  const step = Math.ceil(count / most) || 1
  return new Set(Array.from({ length: count }, (_, i) => i).filter((i) => (count - 1 - i) % step === 0))
}

/** The line in pieces, broken where a value is missing. Points are [position from 0 to 1, height from 0 to 1]. */
export function linePieces(values: (number | null)[], low: number, high: number): [number, number][][] {
  const pieces: [number, number][][] = []
  let open = false
  values.forEach((value, i) => {
    if (value === null) { open = false; return }
    if (!open) pieces.push([])
    open = true
    pieces.at(-1)!.push([(i + 0.5) / values.length, (value - low) / (high - low || 1)])
  })
  return pieces
}

export const isEmpty = (chart: Chart) => (chart.kind === 'donut' ? !chart.parts.some(({ value }) => value > 0)
  : chart.kind === 'bars' ? !chart.rows.length : !chart.series.some(({ values }) => values.some((value) => value !== null && (chart.kind === 'line' || value !== 0))))
