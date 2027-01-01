import 'server-only'
import { Circle, Document, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { axis, isEmpty, linePieces, pieParts, ring, share, shortValue, shownLabels, showValue, type Chart, type Tone } from '@/lib/charts'
import { formatDate } from '@/lib/dates'
import { money } from '@/lib/fees'
import { SchoolHead, type PdfImage } from '@/lib/pdf'
import { asOfToday, daysText, type Days, type Report, type Table } from '@/lib/reports'
import type { SiteInfo } from '@/lib/site'
import { CHART_COLORS, type Tokens } from '@/lib/theme'
import type { Cell, Kind } from '@/lib/xlsx'

const GAP = 12, INNER = 523, HALF = (INNER - GAP) / 2, PAD = 10
const LINE = '#cbd4e6', SOFT = '#4d5a7c', TRACK = '#e9edf5'
const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 9.5, color: '#14203f', paddingTop: 36, paddingBottom: 48, paddingHorizontal: 36 },
  bold: { fontWeight: 700 }, soft: { color: SOFT },
  h1: { fontSize: 18, fontWeight: 700, lineHeight: 1.2 }, h2: { fontSize: 12, fontWeight: 700, marginBottom: 4 },
  figures: { flexDirection: 'row', gap: 8, marginTop: 10 }, figure: { flex: 1, borderWidth: 1, borderColor: LINE, borderRadius: 4, padding: 8 },
  charts: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginTop: 12 }, chart: { width: HALF, borderWidth: 1, borderColor: LINE, borderRadius: 4, padding: PAD },
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 2.5 },
  foot: { position: 'absolute', bottom: 22, left: 36, right: 36, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8.5, color: SOFT },
})

type Paint = (tone: Tone) => string
const ROOM = HALF - 2 * PAD - 2

function Key({ tone, paint }: { tone: Tone; paint: Paint }) {
  return <View style={{ width: 7, height: 7, borderRadius: 1.5, backgroundColor: paint(tone), marginTop: 2.5 }} />
}

function Plot({ chart, paint }: { chart: Extract<Chart, { kind: 'columns' | 'line' }>; paint: Paint }) {
  const { kind, labels, series, unit } = chart, n = labels.length, line = kind === 'line', height = 96, side = 34, width = ROOM - side
  const ticks = axis(series.flatMap(({ values }) => values.filter((value) => value !== null)), unit, !line)
  const low = ticks[0], high = ticks.at(-1)!, up = (value: number) => ((value - low) / (high - low || 1)) * height
  const slot = width / n, bar = Math.min(16, (slot * 0.7) / series.length), shown = shownLabels(n, line ? 5 : 12)
  return (
    <View>
      {series.length > 1 && <View style={{ flexDirection: 'row', gap: 12, marginBottom: 8 }}>{series.map(({ name, tone }) => <View key={name} style={{ flexDirection: 'row', gap: 4 }}><Key tone={tone} paint={paint} /><Text>{name}</Text></View>)}</View>}
      <View style={{ height: height + 6, marginTop: 4 }}>
        {ticks.map((tick, i) => (
          <View key={tick} style={{ position: 'absolute', left: 0, right: 0, bottom: up(tick) - 5, height: 10, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ width: side - 5, fontSize: 7.5, lineHeight: 1.2, textAlign: 'right', color: SOFT }}>{shortValue(tick, unit)}</Text><View style={{ marginLeft: 5, flex: 1, borderTopWidth: 0.5, borderTopColor: i ? LINE : SOFT }} />
          </View>
        ))}
        {line ? (
          <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', left: side, bottom: 0 }}>
            {series.flatMap(({ name, tone, values }) => linePieces(values, low, high).map((piece, i) => <Path key={`${name}${i}`} d={`M ${piece.map(([x, y]) => `${(x * width).toFixed(2)} ${(height - y * height).toFixed(2)}`).join(' L ')}`} stroke={paint(tone)} strokeWidth={1.5} fill="none" />))}
            {series.flatMap(({ name, tone, values }) => { const last = values.at(-1); return last === null || last === undefined ? [] : [<Circle key={name} cx={(n - 0.5) * slot} cy={Math.min(Math.max(height - up(last), 3), height - 3)} r={3} fill={paint(tone)} />] })}
          </Svg>
        ) : labels.map((_, i) => series.map(({ name, tone, values }, j) => (
          <View key={`${i}${name}`} style={{ position: 'absolute', bottom: 0, left: side + (i + 0.5) * slot + (j - series.length / 2) * bar + 0.5, width: bar - 1, height: up(values[i] ?? 0), backgroundColor: paint(tone), borderTopLeftRadius: 1.5, borderTopRightRadius: 1.5 }} />
        )))}
      </View>
      <View style={{ height: 12, marginTop: 3 }}>
        {labels.map((label, i) => shown.has(i) && <Text key={i} style={{ position: 'absolute', left: Math.min(side + (i + 0.5) * slot - 20, ROOM - (n > 12 ? 40 : 20)), width: 40, fontSize: 7.5, textAlign: i === n - 1 && n > 12 ? 'right' : 'center', color: SOFT }}>{label}</Text>)}
      </View>
    </View>
  )
}

function Donut({ chart, paint }: { chart: Extract<Chart, { kind: 'donut' }>; paint: Paint }) {
  const parts = pieParts(chart.parts), total = parts.reduce((all, { value }) => all + value, 0), size = 84
  const ends = parts.map((_, i) => parts.slice(0, i + 1).reduce((all, { value }) => all + value, 0) / total)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>{parts.map(({ name, tone }, i) => <Path key={name} d={ring(ends[i - 1] ?? 0, ends[i], size, 18)} fill={paint(tone)} stroke="#ffffff" strokeWidth={parts.length > 1 ? 1.2 : 0} />)}</Svg>
      <View style={{ flex: 1 }}>
        {parts.map(({ name, value, tone }) => <View key={name} style={{ flexDirection: 'row', gap: 4, paddingVertical: 1.5 }}><Key tone={tone} paint={paint} /><Text style={{ flex: 1, fontSize: 8.5 }}>{name}</Text><Text style={{ fontSize: 8.5, textAlign: 'right' }}>{showValue(value, chart.unit)}  {Math.round(share(value, total))}%</Text></View>)}
      </View>
    </View>
  )
}

function Bars({ chart, paint }: { chart: Extract<Chart, { kind: 'bars' }>; paint: Paint }) {
  const most = chart.most ?? Math.max(...chart.rows.map(({ value }) => value), 1), width = ROOM - 84 - 56
  return (
    <View>
      {chart.rows.map(({ name, value, tone }, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 1.5 }} wrap={false}>
          <Text style={{ width: 84, paddingRight: 6, fontSize: 8.5 }}>{name}</Text>
          <View style={{ width, height: 8, backgroundColor: TRACK }}><View style={{ width: Math.min(value / most, 1) * width, height: 8, backgroundColor: paint(tone ?? 'main') }} /></View>
          <Text style={{ width: 56, textAlign: 'right', fontSize: 8.5 }}>{showValue(value, chart.unit)}</Text>
        </View>
      ))}
    </View>
  )
}

/** A card longer than this would not fit beside another on a page, so its rows may run on to the next. */
const TALL = 30

function ChartBox({ chart, paint }: { chart: Chart; paint: Paint }) {
  const { title, note } = chart
  return (
    <View style={s.chart} wrap={chart.kind === 'bars' && chart.rows.length > TALL}>
      <Text style={s.bold}>{title}</Text>{note && <Text style={s.soft}>{note}</Text>}
      <View style={{ marginTop: 8 }}>{isEmpty(chart) ? <Text style={s.soft}>Nothing in these days.</Text> : chart.kind === 'donut' ? <Donut chart={chart} paint={paint} /> : chart.kind === 'bars' ? <Bars chart={chart} paint={paint} /> : <Plot chart={chart} paint={paint} />}</View>
    </View>
  )
}

const show = (value: Cell, kind: Kind = 'text') => (value === null || value === undefined ? '' : kind === 'money' ? (Number(value) < 0 ? `−${money(-Number(value))}` : money(Number(value))) : kind === 'date' ? formatDate(String(value)) : typeof value === 'number' ? showValue(value, 'number') : value)

export function Rows({ table: { name, title = name, columns, rows } }: { table: Table }) {
  const widths = columns.map(({ width, kind }) => width ?? (kind === 'money' ? 16 : kind === 'number' ? 10 : 18))
  const cell = (at: number) => ({ flexGrow: widths[at], flexShrink: 1, flexBasis: 0, paddingRight: at === columns.length - 1 ? 0 : 6, textAlign: columns[at].kind === 'money' || columns[at].kind === 'number' ? 'right' as const : 'left' as const })
  const total = (at: number) => Math.round(rows.reduce((all, row) => all + (Number(row[at]) || 0) * 100, 0)) / 100
  return (
    <View style={{ marginTop: 16 }}>
      {/* Keeps the heading together with the first rows. */}
      <View minPresenceAhead={60}><Text style={s.h2}>{title}</Text></View>
      <View style={[s.row, s.bold, { borderBottomWidth: 1, borderBottomColor: SOFT, alignItems: 'flex-end' }]}>{columns.map(({ name }, at) => <Text key={name} style={cell(at)}>{name}</Text>)}</View>
      {rows.map((row, i) => <View key={i} style={s.row} wrap={false}>{columns.map(({ kind }, at) => <Text key={at} style={cell(at)}>{show(row[at], kind)}</Text>)}</View>)}
      {rows.length > 1 && columns.some(({ total }) => total) && <View style={[s.row, s.bold, { borderBottomWidth: 0 }]} wrap={false}>{columns.map(({ kind, total: adds }, at) => <Text key={at} style={cell(at)}>{adds ? show(total(at), kind) : at ? '' : 'Total'}</Text>)}</View>}
    </View>
  )
}

/** Each report starts on a page of its own, so that one can be taken out. */
export function ReportsPdf({ reports, days, made, school, logo, colors }: { reports: Report[]; days: Days; made: string; school: SiteInfo; logo: PdfImage | null; colors: Tokens }) {
  const paint: Paint = (tone) => (tone === 'main' ? colors.primary : tone === 'open' || tone === 'wait' || tone === 'closed' ? colors[tone] : CHART_COLORS.light[tone])
  const title = reports.length === 1 ? reports[0].title : 'School report'
  return (
    <Document title={`${title}, ${daysText(days)}`} author={school.school_name}>
      {reports.map((report, i) => (
        <Page key={report.key} size="A4" style={s.page}>
          {!i && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, borderBottomWidth: 2, borderBottomColor: colors.primary, paddingBottom: 10, marginBottom: 14 }}>
              <SchoolHead school={school} logo={logo} />
              <View style={{ flexShrink: 0, alignItems: 'flex-end' }}>{reports.length > 1 && <Text style={s.bold}>{title}</Text>}<Text>{daysText(days)}</Text><Text style={s.soft}>Made on {made}</Text></View>
            </View>
          )}
          <Text style={[s.h1, { color: colors.primary }]}>{report.title}</Text>
          {reports.length > 1 && asOfToday(report.key) && <Text style={s.soft}>On {made}, the day this was made</Text>}
          {report.empty ? <Text style={{ marginTop: 8 }}>{report.empty}</Text> : (
            <>
              <View style={s.figures}>{report.figures.map(({ label, value, unit, note }) => <View key={label} style={s.figure}><Text style={s.soft}>{label}</Text><Text style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.25 }}>{value === null ? '–' : showValue(value, unit)}</Text>{note && <Text style={[s.soft, { fontSize: 8 }]}>{note}</Text>}</View>)}</View>
              {report.charts.length > 0 && <View style={s.charts}>{report.charts.map((chart, at) => <ChartBox key={at} chart={chart} paint={paint} />)}</View>}
              {report.tables.filter(({ rows, excelOnly }) => rows.length && !excelOnly).map((table) => <Rows key={table.name} table={table} />)}
            </>
          )}
          <View style={s.foot} fixed><Text>{school.school_name}</Text><Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} /></View>
        </Page>
      ))}
    </Document>
  )
}
