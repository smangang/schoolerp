import Link from 'next/link'
import { axis, isEmpty, linePieces, pieParts, ring, share, shortValue, shownLabels, showValue, type Chart, type Tone, type Unit } from '@/lib/charts'
import { cn } from '@/lib/utils'

// Drawn on the server. The values under the pointer come from CSS, so a page full of charts needs no script.

const toneColor = (tone: Tone) => (tone === 'main' ? 'var(--primary)' : tone === 'open' || tone === 'wait' || tone === 'closed' ? `var(--${tone})` : `var(--chart-${tone})`)
const LINK = 'text-primary underline underline-offset-4'

export interface TileData { label: string; value: string; note?: React.ReactNode; href?: string; tone?: 'closed' | 'wait' | 'open' }

/** The figures at the top, each leading to where it comes from. */
export function Tiles({ tiles, label = 'Main figures' }: { tiles: TileData[]; label?: string }) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
      {tiles.map(({ label, value, note, href, tone }) => (
        <li key={label} className="relative rounded-lg border bg-card p-4 has-[a:hover]:border-primary">
          <h3 className="text-muted-foreground">{href ? <Link href={href} className="underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:after:ring-3 focus-visible:after:ring-ring/40">{label}</Link> : label}</h3>
          <p className={cn('text-2xl leading-tight font-bold break-words sm:text-3xl', tone === 'closed' && 'text-closed', tone === 'wait' && 'text-wait', tone === 'open' && 'text-open')}>{value}</p>
          {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
        </li>
      ))}
    </ul>
  )
}

export const ChartGrid = ({ children }: { children: React.ReactNode }) => <div className="grid items-stretch gap-4 md:grid-cols-2 print:grid-cols-2">{children}</div>

function Key({ tone, line }: { tone: Tone; line?: boolean }) {
  return <span aria-hidden className={cn('inline-block shrink-0', line ? 'h-0.5 w-4' : 'size-3 rounded-sm')} style={{ background: toneColor(tone) }} />
}

const PLOT = 'h-48'

function Plot({ chart }: { chart: Extract<Chart, { kind: 'columns' | 'line' }> }) {
  const { kind, labels, series, unit } = chart, n = labels.length, line = kind === 'line'
  const ticks = axis(series.flatMap(({ values }) => values.filter((value) => value !== null)), unit, !line)
  const low = ticks[0], high = ticks.at(-1)!, height = (value: number) => ((value - low) / (high - low || 1)) * 100
  const shown = shownLabels(n, line ? 5 : 12)
  return (
    <div aria-hidden className="grid grid-cols-[auto_1fr] gap-x-2 text-sm text-muted-foreground">
      <div className={cn('relative w-12 tabular-nums', PLOT)}>
        {ticks.map((tick) => <span key={tick} className="absolute right-0 translate-y-1/2 leading-none whitespace-nowrap" style={{ bottom: `${height(tick)}%` }}>{shortValue(tick, unit)}</span>)}
      </div>
      <div className={cn('relative', PLOT)}>
        {ticks.map((tick, i) => <div key={tick} className={cn('absolute inset-x-0 border-t', !i && 'border-input')} style={{ bottom: `${height(tick)}%` }} />)}
        {line && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {series.map(({ name, tone, values }) => linePieces(values, low, high).map((piece, i) => {
              const points = piece.map(([x, y]) => `${x * 100} ${100 - y * 100}`)
              return (
                <g key={`${name}${i}`}>
                  {series.length === 1 && <path d={`M ${piece[0][0] * 100} 100 L ${points.join(' L ')} L ${piece.at(-1)![0] * 100} 100 Z`} fill={toneColor(tone)} opacity={0.1} />}
                  <path d={`M ${points.join(' L ')}`} fill="none" stroke={toneColor(tone)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              )
            }))}
          </svg>
        )}
        <div className="absolute inset-0 flex">
          {labels.map((label, i) => (
            // Focus comes from a tap. The keyboard has the table below instead of a stop at every day.
            <div key={i} tabIndex={-1} className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 outline-none">
              {line
                ? <>
                    <span className="absolute inset-y-0 left-1/2 hidden w-px bg-input group-hover:block group-focus:block" />
                    {series.map(({ name, tone, values }) => values[i] !== null && <span key={name} className={cn('absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card box-content', i === n - 1 || n === 1 ? '' : 'opacity-0 group-hover:opacity-100 group-focus:opacity-100')} style={{ bottom: `${height(values[i])}%`, background: toneColor(tone) }} />)}
                  </>
                : series.map(({ name, tone, values }) => <span key={name} className="max-w-6 flex-1 rounded-t group-hover:brightness-110 group-focus:brightness-110" style={{ height: `${height(values[i] ?? 0)}%`, background: toneColor(tone) }} />)}
              <div className={cn('pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-56 rounded-md border bg-card px-3 py-2 text-foreground shadow-lg group-hover:block group-focus:block', i < n / 3 ? 'left-0' : i >= (n * 2) / 3 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                <p className="text-muted-foreground">{label}</p>
                {series.map(({ name, tone, values }) => <p key={name} className="flex items-center gap-2"><Key tone={tone} line /><strong>{values[i] === null ? 'Not marked' : showValue(values[i], unit)}</strong>{series.length > 1 && name}</p>)}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="col-start-2 mt-1.5 flex">
        {labels.map((label, i) => <span key={i} className="relative h-5 min-w-0 flex-1">{shown.has(i) && <span className={cn('absolute whitespace-nowrap', i === n - 1 && n > 12 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>{label}</span>}</span>)}
      </div>
    </div>
  )
}

const SIZE = 160, WIDTH = 30

function Donut({ chart }: { chart: Extract<Chart, { kind: 'donut' }> }) {
  const parts = pieParts(chart.parts), total = parts.reduce((all, { value }) => all + value, 0)
  const ends = parts.map((_, i) => parts.slice(0, i + 1).reduce((all, { value }) => all + value, 0) / total)
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="size-40 shrink-0">
        {parts.map(({ name, value, tone }, i) => (
          <path key={name} d={ring(ends[i - 1] ?? 0, ends[i], SIZE, WIDTH)} fill={toneColor(tone)} stroke="var(--card)" strokeWidth={parts.length > 1 ? 2 : 0} className="hover:brightness-110">
            <title>{`${name}: ${showValue(value, chart.unit)}, ${share(value, total)}%`}</title>
          </path>
        ))}
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="fill-foreground text-lg font-bold">{shortValue(total, chart.unit)}</text>
      </svg>
      <ul className="min-w-44 flex-1">
        {parts.map(({ name, value, tone }) => (
          <li key={name} className="flex items-baseline gap-2 border-t py-1 first:border-t-0">
            <Key tone={tone} /><span className="min-w-0 flex-1 break-words">{name}</span><span className="whitespace-nowrap">{showValue(value, chart.unit)}</span><span className="w-12 text-right text-muted-foreground tabular-nums">{Math.round(share(value, total))}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Bars({ chart }: { chart: Extract<Chart, { kind: 'bars' }> }) {
  const most = chart.most ?? Math.max(...chart.rows.map(({ value }) => value), 1)
  return (
    <ul className="grid grid-cols-[minmax(0,auto)_1fr_auto] items-center gap-x-3 gap-y-1.5">
      {chart.rows.map(({ name, value, tone }, i) => (
        <li key={`${name}${i}`} className="col-span-3 grid grid-cols-subgrid items-center">
          <span className="max-w-36 break-words sm:max-w-44">{name}</span>
          <span aria-hidden className="h-4 rounded-r bg-muted"><span className="block h-full rounded-r" style={{ width: `${Math.min((value / most) * 100, 100)}%`, background: toneColor(tone ?? 'main') }} /></span>
          <span className="text-right tabular-nums">{showValue(value, chart.unit)}</span>
        </li>
      ))}
    </ul>
  )
}

const shown = (value: number | null, unit: Unit) => (value === null ? '' : showValue(value, unit))

/** One chart on a card. Whatever the drawing shows can also be read as text. */
export function ChartCard({ chart, href, more, none = 'Nothing to show yet.', className }: { chart: Chart; href?: string; more?: string; none?: string; className?: string }) {
  const { title, note } = chart, empty = isEmpty(chart)
  return (
    <figure className={cn('flex min-w-0 flex-col rounded-lg border bg-card p-4 break-inside-avoid sm:p-5', className)}>
      <figcaption className="mb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h3 className="min-w-0 text-lg font-bold break-words">{title}</h3>{href && <Link href={href} className={LINK}>{more}</Link>}</div>
        {note && <p className="text-muted-foreground">{note}</p>}
      </figcaption>
      {empty ? <p className="text-muted-foreground">{none}</p> : chart.kind === 'donut' ? <Donut chart={chart} /> : chart.kind === 'bars' ? <Bars chart={chart} /> : (
        <>
          {chart.series.length > 1 && <ul className="mb-4 flex flex-wrap gap-x-5">{chart.series.map(({ name, tone }) => <li key={name} className="flex items-center gap-2"><Key tone={tone} />{name}</li>)}</ul>}
          <Plot chart={chart} />
          <details className="mt-auto pt-3 print:hidden">
            <summary className={`w-fit cursor-pointer ${LINK}`}>Show as a table</summary>
            <table className="mt-2 w-full tabular-nums">
              <thead><tr className="border-b"><td />{chart.series.map(({ name }) => <th key={name} scope="col" className="py-1 pl-3 text-right">{name}</th>)}</tr></thead>
              <tbody>{chart.labels.map((label, i) => <tr key={i} className="border-b last:border-b-0"><th scope="row" className="py-1 text-left font-normal">{label}</th>{chart.series.map(({ name, values }) => <td key={name} className="py-1 pl-3 text-right">{shown(values[i], chart.unit)}</td>)}</tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  )
}
