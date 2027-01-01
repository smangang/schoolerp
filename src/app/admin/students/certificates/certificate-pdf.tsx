import 'server-only'
import { Document, Image, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { designColors, frame, MARGINS, needsLine, paperSize, textSizes, wordingLines, type Design } from '@/lib/certificate-design'
import { CERTIFICATE_LABEL, transferLines, type CertificateDetails, type CertificateType } from '@/lib/certificates'
import { formatDate } from '@/lib/dates'
import { INK, readImage, RED, RULE, type PdfImage } from '@/lib/pdf'
import { getSiteInfo, type SiteInfo } from '@/lib/site'
import { getCertificateColors } from './data'

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', color: INK, fontSize: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  cancelled: { color: RED, fontWeight: 700, fontSize: 13, textAlign: 'center', marginTop: 4 },
  line: { flexDirection: 'row', gap: 8, borderBottomWidth: 0.5, borderColor: RULE, paddingVertical: 4 },
})

export interface Sheet { type: CertificateType; serial_no: string; issued_date: string; details: CertificateDetails; design: Design; cancelled: boolean; photo: PdfImage | null }
interface Shared { school: SiteInfo; logo: PdfImage | null; backgrounds: Map<string, PdfImage | null>; colors: { main: string; accent: string } }

/** What every sheet needs. Each background picture is read once. */
export async function readShared(designs: Design[], sent?: [string, PdfImage]): Promise<Shared> {
  const [school, colors] = await Promise.all([getSiteInfo(), getCertificateColors()])
  const paths = [...new Set(designs.flatMap(({ background }) => background ?? []))]
  const [logo, ...pictures] = await Promise.all([readImage('school-assets', school.school_logo_path), ...paths.map((path) => readImage('school-assets', path))])
  return { school, colors, logo, backgrounds: new Map([...paths.map((path, i) => [path, pictures[i]] as const), ...(sent ? [sent] : [])]) }
}

/** components/certificate-preview.tsx shows the same on a page. Change both together. */
function CertificateSheet({ sheet, shared }: { sheet: Sheet; shared: Shared }) {
  const { type, details, design } = sheet, { school, logo } = shared
  const { width, height } = paperSize(design), { x, y } = MARGINS[design.style], colors = designColors(design, shared.colors)
  const transfer = type === 'TC', { centred } = design, sizes = textSizes(design), background = design.background && shared.backgrounds.get(design.background)
  return (
    <Page size="A4" orientation={design.landscape ? 'landscape' : 'portrait'} style={[s.page, { paddingHorizontal: x, paddingVertical: y }]}>
      <View fixed style={{ position: 'absolute', left: 0, top: 0, width, height }}>
        {background
          // eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt
          ? <Image src={background} style={{ width, height }} />
          : <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>{frame(design, colors).map(({ d, fill, stroke, width, opacity }, i) => <Path key={i} d={d} fill={fill ?? 'none'} stroke={stroke} strokeWidth={width} opacity={opacity} />)}</Svg>}
      </View>
      {design.watermark && logo && (
        <View fixed style={{ position: 'absolute', left: width / 2 - 130, top: height / 2 - 130, width: 260, height: 260, opacity: 0.08 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
          <Image src={logo} style={{ width: 260, height: 260, objectFit: 'contain' }} />
        </View>
      )}
      <View style={[{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: centred ? 'center' : 'flex-start', paddingBottom: 8 }, design.style === 'plain' && !background ? { borderBottomWidth: 2, borderColor: colors.main } : {}]}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
        {design.logo && logo && <Image src={logo} style={{ width: 48, height: 48, objectFit: 'contain' }} />}
        <View style={{ flexShrink: 1, maxWidth: centred ? width - 2 * x - 190 : undefined, alignItems: centred ? 'center' : 'flex-start' }}>
          <Text style={{ fontSize: 17, fontWeight: 700, textAlign: centred ? 'center' : 'left' }}>{school.school_name}</Text>
          <Text style={{ textAlign: centred ? 'center' : 'left' }}>{[school.contact_address?.replace(/\s*\n\s*/g, ', '), school.contact_phone].filter(Boolean).join(', ')}</Text>
          {school.affiliation && <Text style={{ textAlign: centred ? 'center' : 'left' }}>{school.affiliation}</Text>}
        </View>
      </View>
      <View style={[s.between, { marginTop: 8 }]}>
        <Text>No. {sheet.serial_no}</Text>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Text>Date: {formatDate(sheet.issued_date)}</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
          {design.photo && sheet.photo && <Image src={sheet.photo} style={{ width: 64, height: 80, objectFit: 'cover' }} />}
        </View>
      </View>
      <View style={{ flexGrow: 1, justifyContent: centred ? 'center' : 'flex-start' }}>
        <Text style={{ fontSize: transfer ? 20 : sizes.title, fontWeight: 700, color: colors.main, textAlign: 'center', lineHeight: 1.2, marginTop: transfer ? 4 : centred ? 0 : 50 }}>{design.title}</Text>
        {sheet.cancelled && <Text style={s.cancelled}>Cancelled</Text>}
        {transfer ? (
          <View style={{ marginTop: 6 }}>
            {transferLines(details).map(({ label, value }, i) => (
              <View key={label} style={s.line} wrap={false}>
                <Text style={{ width: 18 }}>{i + 1}.</Text>
                <Text style={{ width: 205 }}>{label}</Text>
                <Text style={{ flex: 1, fontWeight: 700 }}>{value}</Text>
              </View>
            ))}
            <Text style={{ marginTop: 8 }}>The details above are taken from the records of the school.</Text>
          </View>
        ) : (
          <View style={{ marginTop: centred ? 14 : 36, gap: sizes.gap, paddingHorizontal: centred ? (design.landscape ? 90 : 30) : 0 }}>
            {wordingLines(design.wording, details, sheet.issued_date).map(({ text, large }, i) => (
              <Text key={i} style={{ textAlign: centred || large ? 'center' : 'left', fontSize: large ? sizes.name : sizes.body, fontWeight: large ? 700 : 400, lineHeight: large ? 1.25 : 1.6 }}>{text}</Text>
            ))}
          </View>
        )}
      </View>
      <View style={[s.between, { paddingTop: transfer ? 30 : 40, alignItems: 'flex-start' }]} wrap={false}>
        {design.signs.map((sign, i) => (
          <View key={i} style={[{ width: 150, alignItems: 'center', paddingTop: 4 }, needsLine(sign) ? { borderTopWidth: 0.75, borderColor: INK } : {}]}>
            {sign.startsWith('Principal') && school.principal_name && <Text style={{ fontWeight: 700, textAlign: 'center' }}>{school.principal_name}</Text>}
            <Text style={{ textAlign: 'center' }}>{sign}</Text>
          </View>
        ))}
      </View>
    </Page>
  )
}

export function CertificatesPdf({ sheets, shared }: { sheets: Sheet[]; shared: Shared }) {
  const [first] = sheets
  return (
    <Document title={sheets.length > 1 ? 'Certificates' : `${CERTIFICATE_LABEL[first.type]} ${first.serial_no}`} author={shared.school.school_name}>
      {sheets.map((sheet) => <CertificateSheet key={sheet.serial_no} sheet={sheet} shared={shared} />)}
    </Document>
  )
}
