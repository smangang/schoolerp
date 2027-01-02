import 'server-only'
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { calendarMonths, shortDays, twoColumns, type CalendarMonth, type CalendarYear } from '@/lib/holiday-calendar'
import type { Holiday } from '@/lib/holidays'
import type { PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'
import type { Tokens } from '@/lib/theme'

const SIDE = 36, INNER = 595.28 - 2 * SIDE, GAP = 16
/** Height of a week in the months. */
const WEEK = 12.5
// Every text with a line height says its size too. Without one, react-pdf reckons with 18 points.
const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 9.5, paddingBottom: 66 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: SIDE, paddingTop: 24, paddingBottom: 18 },
  logo: { backgroundColor: '#ffffff', borderRadius: 6, padding: 5 },
  body: { paddingHorizontal: SIDE, paddingTop: 12 },
  cell: { height: WEEK, alignItems: 'center', justifyContent: 'center', borderRadius: 2.5 },
  day: { fontSize: 8, lineHeight: 1.2, textAlign: 'center' },
  foot: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 52, paddingHorizontal: SIDE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
})

function Month({ month: { name, weeks }, width, colors }: { month: CalendarMonth; width: number; colors: Tokens }) {
  const cell = width / 7
  return (
    <View style={{ width }} wrap={false}>
      <Text style={{ fontSize: 10.5, lineHeight: 1.3, fontWeight: 700, color: colors.primary, paddingLeft: 3 }}>{name}</Text>
      <View style={{ flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: colors.border, marginBottom: 1.5 }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => <View key={i} style={[s.cell, { width: cell }]}><Text style={[s.day, { fontSize: 7, color: i ? colors['muted-foreground'] : colors.destructive }]}>{day}</Text></View>)}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={{ flexDirection: 'row' }}>
          {week.map((one, at) => {
            const off = one?.kind === 'holiday'
            return <View key={at} style={{ width: cell, paddingHorizontal: 1.5, paddingVertical: 0.4 }}><View style={[s.cell, { height: WEEK - 0.8 }, off ? { backgroundColor: colors.primary } : {}]}>{one && <Text style={[s.day, { color: off ? colors['primary-foreground'] : one.kind === 'sunday' ? colors.destructive : colors.foreground }, off ? { fontWeight: 700 } : {}]}>{one.day}</Text>}</View></View>
          })}
        </View>
      ))}
    </View>
  )
}

/** A poster of one school year for the wall, in the colours of the school. One page, unless the list is very long. */
export function CalendarPdf({ year, holidays, school, logo, colors }: { year: CalendarYear; holidays: Holiday[]; school: SiteInfo; logo: PdfImage | null; colors: Tokens }) {
  const months = calendarMonths(year, holidays), some = holidays.some(({ staff_off }) => !staff_off)
  // Three months side by side are easier to read from afar. Four leave more room for a long list.
  const grid = (across: number) => Math.ceil(months.length / across) * (14 + WEEK + 2 + 6 * WEEK + 8), room = 841.89 - 52 - 118 - 34
  const sizes = [{ across: 3, font: 11, date: 98, letters: 26 }, { across: 3, font: 9.5, date: 86, letters: 30 }, { across: 4, font: 9.5, date: 86, letters: 30 }].map((size) => {
    const list = twoColumns(holidays, ({ name }) => Math.ceil(name.length / size.letters))
    return { ...size, list, fits: grid(size.across) + list.height * (size.font * 1.3 + 3) + 24 + (some ? 16 : 0) <= room }
  })
  // The largest that fits on the page, or else large months and the list on a page of its own.
  const { across, font, date, list, fits } = sizes.find(({ fits }) => fits) ?? sizes[0], apart = !fits
  const width = (INNER - (across - 1) * GAP) / across
  const address = school.contact_address?.replace(/,?\s*\n\s*/g, ', ')
  const contact = [school.contact_phone, school.contact_email].filter(Boolean).join('   ')

  const foot = (
    <View style={[s.foot, { backgroundColor: colors.bar, color: colors['bar-foreground'] }]} fixed>
      <View style={{ flex: 1 }}>
        {school.admissions_open && <Text style={{ fontSize: 12, lineHeight: 1.3, fontWeight: 700 }}>Admissions are open</Text>}
        <Text style={{ fontSize: 9.5, lineHeight: 1.3 }}>{contact || school.school_name}</Text>
      </View>
      {school.affiliation && <Text style={{ maxWidth: 220, fontSize: 8.5, lineHeight: 1.3, textAlign: 'right' }}>{school.affiliation.replace(/\s*\n\s*/g, ', ')}</Text>}
    </View>
  )
  const days = (
    <View style={{ marginTop: apart ? 0 : 4 }}>
      <Text style={{ fontSize: 13, lineHeight: 1.3, fontWeight: 700, color: colors.primary, marginBottom: 3 }}>List of holidays</Text>
      <View style={{ flexDirection: 'row', gap: 20 }}>
        {list.columns.map((rows, i) => (
          <View key={i} style={{ flex: 1 }}>
            {rows.map((row) => (
              <View key={row.id} style={{ flexDirection: 'row', gap: 8, borderBottomWidth: 0.5, borderBottomColor: colors.border, paddingVertical: 1.2 }} wrap={false}>
                <Text style={{ width: date, fontSize: font, lineHeight: 1.3, fontWeight: 700 }}>{shortDays(row)}</Text>
                <Text style={{ flex: 1, fontSize: font, lineHeight: 1.3 }}>{row.name}{row.staff_off ? '' : ' *'}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      {some && <Text style={{ marginTop: 4, fontSize: 8.5, lineHeight: 1.3, color: colors['muted-foreground'] }}>* Only the students are off. The staff work on these days.</Text>}
    </View>
  )
  return (
    <Document title={`Holiday calendar ${year.name}`} author={school.school_name}>
      <Page size="A4" style={[s.page, { color: colors.foreground }]}>
        <View style={[s.head, { backgroundColor: colors.bar, color: colors['bar-foreground'] }]}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
          {logo && <View style={s.logo}><Image src={logo} style={{ width: 52, height: 52, objectFit: 'contain' }} /></View>}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: school.school_name.length > 32 ? 16 : 21, lineHeight: 1.2, fontWeight: 700 }}>{school.school_name}</Text>
            {address && <Text style={{ marginTop: 2, fontSize: 9.5, lineHeight: 1.3 }}>{address}</Text>}
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.signal, color: colors['signal-foreground'], paddingHorizontal: SIDE, paddingVertical: 5 }}>
          <Text style={{ fontSize: 15, lineHeight: 1.25, fontWeight: 700 }}>Holiday calendar {year.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 11, height: 11, borderRadius: 2.5, backgroundColor: colors.primary }} /><Text style={{ fontSize: 9.5, lineHeight: 1.3 }}>Holiday. Sundays are off too.</Text></View>
        </View>
        <View style={s.body}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP - 0.1, rowGap: 8 }}>{months.map((month) => <Month key={month.name} month={month} width={width} colors={colors} />)}</View>
          {!apart && days}
        </View>
        {foot}
      </Page>
      {apart && <Page size="A4" style={[s.page, { color: colors.foreground, paddingTop: 30, paddingHorizontal: SIDE }]}>{days}{foot}</Page>}
    </Document>
  )
}
