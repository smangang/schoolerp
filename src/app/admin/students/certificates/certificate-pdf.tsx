import 'server-only'
import { Fragment } from 'react'
import { Document, Image, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { designColors, frame, INLINE, inlineName, MARGINS, nameLook, needsLine, paperSize, RIBBON, textSizes, wordingLines, type Design } from '@/lib/certificate-design'
import { pngSize, SIGNATURE, signKey, type Signatures } from '@/lib/certificate-signatures'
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

export interface Sheet { type: CertificateType; serial_no: string; issued_date: string; details: CertificateDetails; design: Design; cancelled: boolean; photo: PdfImage | null; signatures: Signatures | null }
interface Shared { school: SiteInfo; logo: PdfImage | null; backgrounds: Map<string, PdfImage | null>; signatures: Map<string, PdfImage | null>; colors: { main: string; accent: string } }

const readAll = async (bucket: 'school-assets' | 'signatures', paths: string[]) => new Map(await Promise.all([...new Set(paths)].map(async (path) => [path, await readImage(bucket, path)] as const)))

/** What every sheet needs. Each picture is read once. */
export async function readShared(designs: Design[], signatures: (Signatures | null)[], sent?: [string, PdfImage]): Promise<Shared> {
  const [school, colors] = await Promise.all([getSiteInfo(), getCertificateColors()])
  const [logo, backgrounds, signed] = await Promise.all([
    readImage('school-assets', school.school_logo_path), readAll('school-assets', designs.flatMap(({ background }) => background ?? [])),
    readAll('signatures', signatures.flatMap((all) => Object.values(all ?? {}).map(({ path }) => path))),
  ])
  if (sent) backgrounds.set(...sent)
  return { school, colors, logo, backgrounds, signatures: signed }
}

function Ink({ picture }: { picture: PdfImage }) {
  const { width, height } = pngSize(picture.data), scale = Math.min(SIGNATURE.width / width, SIGNATURE.height / height)
  // eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt
  return <Image src={picture} style={{ width: width * scale, height: height * scale }} />
}

/** components/certificate-preview.tsx shows the same on a page. Change both together. */
function CertificateSheet({ sheet, shared }: { sheet: Sheet; shared: Shared }) {
  const { type, details, design } = sheet, { school, logo } = shared
  const { width, height } = paperSize(design), { x, y } = MARGINS[design.style], colors = designColors(design, shared.colors)
  const transfer = type === 'TC', { centred } = design, sizes = textSizes(design), background = design.background && shared.backgrounds.get(design.background)
  const place = logo && design.logo ? design.logoPlace : null, size = design.logoSize, above = place === 'above', middle = centred || above
  // At the edges the name of the school is centred on the paper, so the other side gets the same space.
  const edge = place === 'left' || place === 'right', space = edge && centred && <View style={{ width: size }} />
  // eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt
  const mark = logo && <Image src={logo} style={{ width: size, height: size, objectFit: 'contain' }} />
  const inked = design.signs.map((sign) => { const own = sheet.signatures?.[signKey(sign)], picture = own && shared.signatures.get(own.path); return picture ? { picture, name: own.name } : null })
  const foot = place === 'foot', room = Math.max(inked.some(Boolean) ? SIGNATURE.height + 2 : 0, foot ? size - 24 : 0)
  const written = (text: string, points: number) => { const { family, size, weight } = nameLook(design.nameFont, text); return { ...(family && { fontFamily: family }), fontSize: points * size, fontWeight: weight } }
  const within = (text: string, points: number) => { const look = inlineName(design.nameFont, text, points); return look && { fontFamily: look.family, fontSize: look.points, fontWeight: 400 as const } }
  const transferName = transfer && within(details.name, 15)
  return (
    <Page size="A4" orientation={design.landscape ? 'landscape' : 'portrait'} style={[s.page, { paddingHorizontal: x, paddingVertical: y }]}>
      <View fixed style={{ position: 'absolute', left: 0, top: 0, width, height }}>
        {background
          // eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt
          ? <Image src={background} style={{ width, height }} />
          : <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>{frame(design, colors).map(({ d, fill, stroke, width, opacity }, i) => <Path key={i} d={d} fill={fill ?? 'none'} stroke={stroke} strokeWidth={width} opacity={opacity} />)}</Svg>}
      </View>
      {design.watermark && logo && (
        <View fixed style={{ position: 'absolute', left: (width - design.watermarkSize) / 2, top: (height - design.watermarkSize) / 2, width: design.watermarkSize, height: design.watermarkSize, opacity: 0.08 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
          <Image src={logo} style={{ width: design.watermarkSize, height: design.watermarkSize, objectFit: 'contain' }} />
        </View>
      )}
      <View style={[{ flexDirection: above ? 'column' : 'row', gap: above ? 4 : 10, alignItems: 'center', justifyContent: centred ? 'center' : 'flex-start', paddingBottom: 8, paddingHorizontal: edge && design.style === 'ribbons' && !background ? RIBBON : 0 }, design.style === 'plain' && !background ? { borderBottomWidth: 2, borderColor: colors.main } : {}]}>
        {place === 'beside' || place === 'left' || above ? mark : space}
        <View style={[{ alignItems: middle ? 'center' : 'flex-start' }, edge ? { flexGrow: 1, flexBasis: 0 } : { flexShrink: 1, maxWidth: middle ? width - 2 * x - 190 : undefined }]}>
          <Text style={{ fontSize: 17, fontWeight: 700, textAlign: middle ? 'center' : 'left' }}>{school.school_name}</Text>
          <Text style={{ textAlign: middle ? 'center' : 'left' }}>{[school.contact_address?.replace(/\s*\n\s*/g, ', '), school.contact_phone].filter(Boolean).join(', ')}</Text>
          {school.affiliation && <Text style={{ textAlign: middle ? 'center' : 'left' }}>{school.affiliation}</Text>}
        </View>
        {place === 'right' ? mark : place === 'left' && space}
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
                <Text style={[{ flex: 1, fontWeight: 700 }, !i && transferName ? { ...transferName, lineHeight: 1 } : {}]}>{value}</Text>
              </View>
            ))}
            <Text style={{ marginTop: 8 }}>The details above are taken from the records of the school.</Text>
          </View>
        ) : (
          <View style={{ marginTop: centred ? 14 : 36, gap: sizes.gap, paddingHorizontal: centred ? (design.landscape ? 90 : 30) : 0 }}>
            {wordingLines(design.wording, details, sheet.issued_date).map(({ text, large, parts }, i) => (
              <Text key={i} style={{ textAlign: centred || large ? 'center' : 'left', ...(large ? written(text, sizes.name) : { fontSize: sizes.body }), lineHeight: large ? 1.25 : 1.6 }}>
                {large ? text : parts.map((part, at) => (part.name ? <Text key={at} style={within(part.text, sizes.body * INLINE) ?? {}}>{part.text}</Text> : part.text))}
              </Text>
            ))}
          </View>
        )}
      </View>
      <View style={[s.between, { paddingTop: room ? 8 : transfer ? 30 : 40, alignItems: 'flex-start' }]} wrap={false}>
        {design.signs.map((sign, i) => {
          const own = inked[i], name = own?.name ?? (sign.startsWith('Principal') ? school.principal_name : null)
          return (
            <Fragment key={i}>
              {/* The logo stands between two signatures, or in the middle with an empty place at the other end. */}
              <View style={{ width: 150 }}>
                {room > 0 && <View style={{ height: room, alignItems: 'center', justifyContent: 'flex-end' }}>{own && <Ink picture={own.picture} />}</View>}
                <View style={[{ alignItems: 'center', paddingTop: 4 }, needsLine(sign) ? { borderTopWidth: 0.75, borderColor: INK } : {}]}>
                  {name && <Text style={{ fontWeight: 700, textAlign: 'center' }}>{name}</Text>}
                  <Text style={{ textAlign: 'center' }}>{sign}</Text>
                </View>
              </View>
              {foot && !i && mark}
            </Fragment>
          )
        })}
        {foot && design.signs.length === 1 && <View style={{ width: 150 }} />}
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
