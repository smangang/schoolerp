import 'server-only'
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatDateTime } from '@/lib/dates'
import { amountInWords, billName, MODE_LABEL, money, receiptNo } from '@/lib/fees'
import { INK, RED, RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'
import type { Receipt } from '../../../data'

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 10, color: INK },
  copy: { paddingHorizontal: 40 },
  half: { height: '50%', paddingTop: 26, paddingBottom: 18 },
  // On the page itself, so every page of a long receipt keeps its margins.
  full: { paddingVertical: 30 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  bold: { fontWeight: 700 },
  line: { borderTopWidth: 0.75, borderColor: RULE, paddingVertical: 3.5 },
  cancelled: { color: RED, fontWeight: 700, fontSize: 13 },
  cut: { position: 'absolute', top: '50%', left: 0, right: 0, borderTopWidth: 0.75, borderStyle: 'dashed', borderColor: RULE },
})
/** More lines than this do not fit on half a page. */
const HALF_PAGE_LINES = 7

function Copy({ receipt, school, logo, label, half }: { receipt: Receipt; school: SiteInfo; logo: PdfImage | null; label: string; half: boolean }) {
  const student = receipt.students
  return (
    <View style={half ? [s.copy, s.half] : s.copy}>
      <View style={s.row}>
        <SchoolHead school={school} logo={logo} />
        <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          <Text style={{ fontSize: 13, fontWeight: 700 }}>Fee receipt {receiptNo(receipt.receipt_no)}</Text>
          <Text>{formatDateTime(receipt.paid_at)}</Text>
          <Text>{label}</Text>
        </View>
      </View>
      {receipt.cancelled_at && <Text style={s.cancelled}>Cancelled: {receipt.cancel_reason}</Text>}
      <View style={[s.row, { marginTop: 10, marginBottom: 8 }]}>
        <Text style={{ flexShrink: 1 }}><Text style={s.bold}>{student.full_name}</Text>, {receipt.class_name}{student.guardian_name && `, child of ${student.guardian_name}`}</Text>
        <Text style={{ flexShrink: 0 }}>Admission no. {student.admission_no}</Text>
      </View>
      {receipt.transactions.map(({ amount_paid, fee_invoices }, i) => (
        <View key={i} style={[s.row, s.line]} wrap={false}><Text style={{ flexShrink: 1 }}>{billName(fee_invoices)}</Text><Text>{money(amount_paid)}</Text></View>
      ))}
      <View style={[s.row, s.line, { fontSize: 12, fontWeight: 700, borderTopWidth: 1.5 }]} wrap={false}><Text>Total received</Text><Text>{money(receipt.total)}</Text></View>
      <Text>{amountInWords(receipt.total)}</Text>
      <Text>Paid by {MODE_LABEL[receipt.payment_mode]}{receipt.reference && `, transaction ${receipt.reference}`}</Text>
      <View style={[s.row, { marginTop: 'auto', paddingTop: 24 }]} wrap={false}>
        <Text>Received by {receipt.collector?.full_name ?? (receipt.payment_mode === 'Razorpay' ? 'the portal' : 'the school office')}</Text>
        <Text>Signature and stamp</Text>
      </View>
    </View>
  )
}

/** One A4 page to cut in half, or a page for each copy when the receipt is long. Parents get only their own copy. */
export function ReceiptPdf({ receipt, school, logo, parentOnly = false }: { receipt: Receipt; school: SiteInfo; logo: PdfImage | null; parentOnly?: boolean }) {
  const half = receipt.transactions.length <= HALF_PAGE_LINES
  const copies = parentOnly ? ['Parent’s copy'] : ['Parent’s copy', 'School’s copy']
  return (
    <Document title={`Receipt ${receiptNo(receipt.receipt_no)}`} author={school.school_name}>
      {half ? (
        <Page size="A4" style={s.page}>
          {copies.map((label) => <Copy key={label} receipt={receipt} school={school} logo={logo} label={label} half />)}
          {!parentOnly && <View style={s.cut} />}
        </Page>
      ) : copies.map((label) => <Page key={label} size="A4" style={[s.page, s.full]}><Copy receipt={receipt} school={school} logo={logo} label={label} half={false} /></Page>)}
    </Document>
  )
}
