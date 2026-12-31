import 'server-only'
import { Document, Image, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import qrcode from 'qrcode-generator'
import { formatDate } from '@/lib/dates'
import { COBALT, INK, RULE, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'

export interface Card {
  full_name: string
  admission_no: string
  dob: string | null
  blood_group: string | null
  guardian_name: string | null
  guardian_phone: string | null
  address: string | null
  photo_path: string | null
  photo: PdfImage | null
  classes: { name: string }
  sections: { section_name: string } | null
}

const PER_PAGE = 10
// A bank card, 85.6 by 54 mm, in points.
const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', color: INK, fontSize: 7, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: 6, paddingHorizontal: 51, paddingTop: 26 },
  card: { width: 242.6, height: 153, borderWidth: 0.5, borderColor: RULE, overflow: 'hidden' },
  band: { height: 32, backgroundColor: COBALT, color: '#ffffff', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  logo: { width: 24, height: 24, objectFit: 'contain', backgroundColor: '#ffffff' },
  body: { flexDirection: 'row', gap: 8, padding: 7, height: 120 },
  photo: { width: 58, height: 72, objectFit: 'cover' },
  noPhoto: { width: 58, height: 72, borderWidth: 0.5, borderColor: RULE, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 11, fontWeight: 700, maxLines: 2, textOverflow: 'ellipsis', lineHeight: 1.15, marginBottom: 2 },
})

/** The admission number as a QR code, so a card can be read without the internet. */
function Qr({ text }: { text: string }) {
  const code = qrcode(0, 'M')
  code.addData(text, 'Byte')
  code.make()
  const size = code.getModuleCount()
  let d = ''
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (code.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
  return <Svg viewBox={`0 0 ${size} ${size}`} style={{ width: 38, height: 38 }}><Path d={d} fill="#000000" /></Svg>
}

function Line({ label, value, lines = 1 }: { label: string; value: string | null; lines?: number }) {
  return value ? <Text style={{ maxLines: lines, textOverflow: 'ellipsis' }}>{label} <Text style={{ fontWeight: 700 }}>{value}</Text></Text> : null
}

/* eslint-disable jsx-a11y/alt-text -- PDF images have no alt */
export function CardsPdf({ cards, school, logo, validUntil }: { cards: Card[]; school: SiteInfo; logo: PdfImage | null; validUntil: string | null }) {
  const pages = Array.from({ length: Math.ceil(cards.length / PER_PAGE) }, (_, i) => cards.slice(i * PER_PAGE, (i + 1) * PER_PAGE))
  return (
    <Document title="ID cards" author={school.school_name}>
      {pages.map((page, i) => (
        <Page key={i} size="A4" style={s.page}>
          {page.map((card) => (
            <View key={card.admission_no} style={s.card} wrap={false}>
              <View style={s.band}>
                {logo && <Image src={logo} style={s.logo} />}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: 700, maxLines: 1, textOverflow: 'ellipsis' }}>{school.school_name}</Text>
                  {school.contact_phone && <Text style={{ maxLines: 1, textOverflow: 'ellipsis' }}>{school.contact_phone}</Text>}
                </View>
              </View>
              <View style={s.body}>
                <View style={{ justifyContent: 'space-between' }}>
                  {card.photo ? <Image src={card.photo} style={s.photo} /> : <View style={s.noPhoto}><Text>Photo</Text></View>}
                  <Text>Principal</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{card.full_name}</Text>
                  <Text style={{ fontWeight: 700 }}>{[card.classes.name, card.sections?.section_name].filter(Boolean).join(' ')}</Text>
                  <Line label="Admission no." value={card.admission_no} />
                  <Line label="Born" value={card.dob && formatDate(card.dob)} />
                  <Line label="Blood group" value={card.blood_group} />
                  <View style={{ marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                    <View style={{ flex: 1 }}>
                      <Line label="Child of" value={card.guardian_name} />
                      <Line label="Phone" value={card.guardian_phone} />
                      <Line label="" value={card.address?.replace(/\s*\n\s*/g, ', ') ?? null} lines={2} />
                      {validUntil && <Text>Valid until {formatDate(validUntil)}</Text>}
                    </View>
                    <Qr text={card.admission_no} />
                  </View>
                </View>
              </View>
            </View>
          ))}
        </Page>
      ))}
    </Document>
  )
}
