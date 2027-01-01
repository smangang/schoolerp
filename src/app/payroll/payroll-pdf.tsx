import 'server-only'
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { Rows } from '@/app/reports/reports-pdf'
import { formatDate } from '@/lib/dates'
import { amountInWords, money, monthName } from '@/lib/fees'
import { RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import { register, staffNo, type PayLine, type Payslip } from '@/lib/payroll'
import type { SiteInfo } from '@/lib/site'

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 10, color: '#14203f', padding: 40 },
  wide: { fontFamily: 'Anek Latin', fontSize: 8, color: '#14203f', paddingTop: 30, paddingBottom: 40, paddingHorizontal: 30 },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, borderBottomWidth: 2, paddingBottom: 10, marginBottom: 14 },
  title: { fontSize: 15, fontWeight: 700 }, bold: { fontWeight: 700 }, soft: { color: '#4d5a7c' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 5 }, fact: { width: '50%', flexDirection: 'row', paddingRight: 10 },
  columns: { flexDirection: 'row', marginTop: 16, borderWidth: 1, borderColor: RULE }, column: { flex: 1, padding: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 2.5 },
  sign: { width: 170, borderTopWidth: 1, borderTopColor: RULE, paddingTop: 4, textAlign: 'center' },
})

interface Look { school: SiteInfo; logo: PdfImage | null; color: string }

const Lines = ({ title, lines, total, sum }: { title: string; lines: (PayLine & { full?: number })[]; total: string; sum: number }) => (
  <>
    <Text style={[s.bold, { marginBottom: 4 }]}>{title}</Text>
    {lines.map(({ name, full, amount }, i) => <View key={i} style={s.line}><Text style={{ flexShrink: 1 }}>{name}{full !== undefined && full !== amount ? ` (of ${money(full)})` : ''}</Text><Text>{money(amount)}</Text></View>)}
    {!lines.length && <Text style={s.soft}>Nothing</Text>}
    <View style={[s.line, s.bold, { borderTopWidth: 1, borderTopColor: RULE, marginTop: 4, paddingTop: 5 }]}><Text>{total}</Text><Text>{money(sum)}</Text></View>
  </>
)

/** One page for each person. */
export function PayslipsPdf({ slips, school, logo, color }: Look & { slips: Payslip[] }) {
  const month = monthName(slips[0].month.slice(0, 7))
  return (
    <Document title={`Payslip ${month}`} author={school.school_name}>
      {slips.map((slip) => {
        const { person } = slip
        const facts: [string, string | null][] = [
          ['Name', person.name], ['Staff no.', staffNo(person.no)], ['Job', person.job], ['Joined on', formatDate(person.joined_on)], ['Days paid', `${slip.days} of 30`],
          ['Bank account', person.account && `${person.account}${person.ifsc ? `, ${person.ifsc}` : ''}`], ['PAN', person.pan], ['UAN', person.uan],
        ]
        return (
          <Page key={slip.id} size="A4" style={s.page}>
            <View style={[s.head, { borderBottomColor: color }]}><SchoolHead school={school} logo={logo} /><View style={{ flexShrink: 0, alignItems: 'flex-end' }}><Text style={[s.title, { color }]}>Payslip</Text><Text style={s.bold}>{month}</Text></View></View>
            <View style={s.facts}>{facts.filter(([, value]) => value).map(([name, value]) => <View key={name} style={s.fact}><Text style={[s.soft, { width: 74 }]}>{name}</Text><Text style={{ flex: 1 }}>{value}</Text></View>)}</View>
            <View style={s.columns}>
              <View style={[s.column, { borderRightWidth: 1, borderRightColor: RULE }]}><Lines title="Earned" lines={slip.earnings} total="Total earned" sum={slip.gross} /></View>
              <View style={s.column}><Lines title="Held back" lines={slip.deductions} total="Total held back" sum={slip.gross - slip.net} /></View>
            </View>
            <View style={{ marginTop: 14, padding: 10, borderWidth: 1.5, borderColor: color }}>
              <View style={s.line}><Text style={s.title}>{slip.payment_id ? 'Paid' : 'To be paid'}</Text><Text style={s.title}>{money(slip.net)}</Text></View>
              <Text style={s.soft}>{amountInWords(slip.net)}</Text>
            </View>
            {slip.pf_employer > 0 && <Text style={{ marginTop: 10 }}>The school adds {money(slip.pf_employer)} to the Provident Fund. This is not part of the salary above.</Text>}
            {slip.note && <Text style={{ marginTop: 10 }}>{slip.note}</Text>}
            <View style={{ marginTop: 60, alignItems: 'flex-end' }}><Text style={s.sign}>For {school.school_name}</Text></View>
          </Page>
        )
      })}
    </Document>
  )
}

/** The whole month on paper, to be signed. */
export function RegisterPdf({ slips, month, standing, school, logo, color }: Look & { slips: Payslip[]; month: string; standing: string }) {
  return (
    <Document title={`Salaries ${monthName(month)}`} author={school.school_name}>
      <Page size="A4" orientation="landscape" style={s.wide}>
        <View style={[s.head, { borderBottomColor: color, marginBottom: 0 }]}><SchoolHead school={school} logo={logo} /><View style={{ flexShrink: 0, alignItems: 'flex-end' }}><Text style={[s.title, { color }]}>Salaries of {monthName(month)}</Text><Text>{standing}</Text></View></View>
        <Rows table={register(slips, false)} />
        <View style={{ marginTop: 50, flexDirection: 'row', justifyContent: 'space-between' }} wrap={false}><Text style={s.sign}>Prepared by</Text><Text style={s.sign}>Checked by</Text><Text style={s.sign}>Principal</Text></View>
        <View style={{ position: 'absolute', bottom: 18, left: 30, right: 30, flexDirection: 'row', justifyContent: 'space-between', color: '#4d5a7c' }} fixed><Text>{school.school_name}</Text><Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} /></View>
      </Page>
    </Document>
  )
}
