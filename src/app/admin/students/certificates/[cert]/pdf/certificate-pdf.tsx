import 'server-only'
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { CERTIFICATE_LABEL, letter, transferLines } from '@/lib/certificates'
import { formatDate } from '@/lib/dates'
import { COBALT, INK, RED, RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'
import type { Certificate } from '../../data'

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', color: INK, fontSize: 10, paddingHorizontal: 48, paddingTop: 36, paddingBottom: 32 },
  head: { borderBottomWidth: 2, borderColor: COBALT, paddingBottom: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  title: { fontSize: 20, fontWeight: 700, color: COBALT, textAlign: 'center' },
  cancelled: { color: RED, fontWeight: 700, fontSize: 13, textAlign: 'center', marginTop: 4 },
  line: { flexDirection: 'row', gap: 8, borderBottomWidth: 0.5, borderColor: RULE, paddingVertical: 4 },
  signs: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 46 },
})

export function CertificatePdf({ certificate, school, logo }: { certificate: Certificate; school: SiteInfo; logo: PdfImage | null }) {
  const { type, details } = certificate
  const transfer = type === 'TC'
  return (
    <Document title={`${CERTIFICATE_LABEL[type]} ${certificate.serial_no}`} author={school.school_name}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <SchoolHead school={school} logo={logo} />
          {school.affiliation && <Text style={{ marginTop: 4 }}>{school.affiliation}</Text>}
        </View>
        <View style={[s.between, { marginTop: 8, marginBottom: transfer ? 6 : 50 }]}>
          <Text>No. {certificate.serial_no}</Text>
          <Text>Date: {formatDate(certificate.issued_date)}</Text>
        </View>
        <Text style={s.title}>{CERTIFICATE_LABEL[type]}</Text>
        {certificate.cancelled_at && <Text style={s.cancelled}>Cancelled</Text>}
        {transfer ? (
          <View style={{ marginTop: 8 }}>
            {transferLines(details).map(({ label, value }, i) => (
              <View key={label} style={s.line} wrap={false}>
                <Text style={{ width: 18 }}>{i + 1}.</Text>
                <Text style={{ width: 205 }}>{label}</Text>
                <Text style={{ flex: 1, fontWeight: 700 }}>{value}</Text>
              </View>
            ))}
            <Text style={{ marginTop: 10 }}>The details above are taken from the records of the school.</Text>
          </View>
        ) : (
          <View style={{ marginTop: 32, gap: 16, fontSize: 13, lineHeight: 1.7 }}>
            {letter(type as 'Bonafide' | 'Character', details).map((text) => <Text key={text}>{text}</Text>)}
          </View>
        )}
        <View style={s.signs} wrap={false}>
          {transfer ? <><Text>Prepared by</Text><Text>Checked by</Text></> : <Text>School seal</Text>}
          <View style={{ alignItems: 'flex-end' }}>
            {school.principal_name && <Text style={{ fontWeight: 700 }}>{school.principal_name}</Text>}
            <Text>Principal{transfer && ', with school seal'}</Text>
          </View>
        </View>
      </Page>
    </Document>
  )
}
