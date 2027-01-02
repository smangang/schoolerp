import { Fragment } from 'react'
import { designColors, frame, INLINE, inlineName, MARGINS, NAME_FONTS, nameLook, needsLine, paperSize, RIBBON, SAMPLE, SAMPLE_DATE, textSizes, wordingLines, type Design } from '@/lib/certificate-design'
import { SIGNATURE, signKey } from '@/lib/certificate-signatures'
import { transferLines, type CertificateType } from '@/lib/certificates'
import { formatDate } from '@/lib/dates'

export interface PreviewSchool { name: string; address: string; affiliation: string | null; principal: string | null; logo: string | null; colors: { main: string; accent: string } }

/** Signature pictures by the title under the line. */
export type PreviewSignatures = Record<string, { src: string; name: string | null }>

const INK = '#14203f'

const FACES = Object.values(NAME_FONTS).flatMap(({ name, file }) => (file ? [`@font-face{font-family:'${name}';src:url(/fonts/${file}.ttf);font-display:swap}`] : [])).join('')
/** The typefaces for names, only on pages that show them. */
export const NameFaces = () => <style href="certificate-names" precedence="default">{FACES}</style>

const written = (font: Design['nameFont'], text: string, points: number) => { const { family, size, weight } = nameLook(font, text); return { fontFamily: family ? `'${family}'` : undefined, fontSize: points * size, fontWeight: weight } }
const within = (font: Design['nameFont'], text: string, points: number) => { const look = inlineName(font, text, points); return look ? { fontFamily: `'${look.family}'`, fontSize: look.points, fontWeight: 400, lineHeight: 1 } : undefined }

/** A certificate with an invented student, drawn in the PDF's points and scaled to the place it has. certificate-pdf.tsx prints the same. Change both together. */
export function CertificatePreview({ type, design, school, background, signatures, className }: { type: CertificateType; design: Design; school: PreviewSchool; background: string | null; signatures: PreviewSignatures | null; className?: string }) {
  const { width, height } = paperSize(design), { x, y } = MARGINS[design.style], colors = designColors(design, school.colors)
  const details = SAMPLE[type], transfer = type === 'TC', { centred } = design, sizes = textSizes(design), align = centred ? 'center' : 'left'
  const place = school.logo && design.logo ? design.logoPlace : null, size = design.logoSize, above = place === 'above', middle = centred || above
  const edge = place === 'left' || place === 'right', space = edge && centred && <div style={{ width: size, flexShrink: 0 }} />
  // eslint-disable-next-line @next/next/no-img-element
  const mark = school.logo && <img src={school.logo} alt="" style={{ width: size, height: size, flexShrink: 0, objectFit: 'contain' }} />
  const inked = design.signs.map((sign) => signatures?.[signKey(sign)]), foot = place === 'foot', room = Math.max(inked.some(Boolean) ? SIGNATURE.height + 2 : 0, foot ? size - 24 : 0)
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Example: ${design.title}`} className={className} style={{ background: '#fff' }}>
      <NameFaces />
      {background ? <image href={background} width={width} height={height} preserveAspectRatio="none" />
        : frame(design, colors).map(({ d, fill, stroke, width, opacity }, i) => <path key={i} d={d} fill={fill ?? 'none'} stroke={stroke} strokeWidth={width} opacity={opacity} />)}
      {design.watermark && school.logo && <image href={school.logo} x={(width - design.watermarkSize) / 2} y={(height - design.watermarkSize) / 2} width={design.watermarkSize} height={design.watermarkSize} opacity={0.08} />}
      <foreignObject width={width} height={height}>
        <div style={{ boxSizing: 'border-box', width, height, padding: `${y}px ${x}px`, display: 'flex', flexDirection: 'column', overflow: 'hidden', color: INK, fontSize: 10, lineHeight: 1.45 }}>
          <div style={{ display: 'flex', flexDirection: above ? 'column' : 'row', gap: above ? 4 : 10, alignItems: 'center', justifyContent: centred ? 'center' : 'flex-start', padding: `0 ${edge && design.style === 'ribbons' && !background ? RIBBON : 0}px 8px`, borderBottom: design.style === 'plain' && !background ? `2px solid ${colors.main}` : undefined }}>
            {place === 'beside' || place === 'left' || above ? mark : space}
            <div style={{ textAlign: middle ? 'center' : 'left', ...(edge ? { flex: '1 1 0' } : { maxWidth: middle ? width - 2 * x - 190 : undefined }) }}>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{school.name}</div>
              <div>{school.address}</div>
              {school.affiliation && <div>{school.affiliation}</div>}
            </div>
            {place === 'right' ? mark : place === 'left' && space}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
            <span>No. 2027/001</span>
            <span style={{ display: 'grid', justifyItems: 'end', gap: 6 }}>Date: {formatDate(SAMPLE_DATE)}{design.photo && <span style={{ display: 'grid', placeItems: 'center', width: 64, height: 80, background: '#dfe5f0' }}>Photo</span>}</span>
          </div>
          <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: centred ? 'center' : 'flex-start', overflowWrap: 'anywhere' }}>
            <div style={{ fontSize: transfer ? 20 : sizes.title, fontWeight: 700, color: colors.main, textAlign: 'center', lineHeight: 1.2, marginTop: transfer ? 4 : centred ? 0 : 50 }}>{design.title}</div>
            {transfer ? (
              <div style={{ marginTop: 6 }}>
                {transferLines(details).map(({ label, value }, i) => <div key={label} style={{ display: 'grid', gridTemplateColumns: '18px 205px 1fr', gap: 8, borderBottom: '0.5px solid #8391b3', padding: '4px 0' }}><span>{i + 1}.</span><span>{label}</span><strong style={i ? undefined : within(design.nameFont, value, 15)}>{value}</strong></div>)}
                <div style={{ marginTop: 8 }}>The details above are taken from the records of the school.</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: sizes.gap, marginTop: centred ? 14 : 36, padding: centred ? (design.landscape ? '0 90px' : '0 30px') : 0 }}>
                {wordingLines(design.wording, details, SAMPLE_DATE).map(({ text, large, parts }, i) => (
                  <div key={i} style={{ textAlign: large ? 'center' : align, ...(large ? written(design.nameFont, text, sizes.name) : { fontSize: sizes.body }), lineHeight: large ? 1.25 : 1.6 }}>
                    {large ? text : parts.map((part, at) => (part.name ? <span key={at} style={within(design.nameFont, part.text, sizes.body * INLINE)}>{part.text}</span> : part.text))}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, paddingTop: room ? 8 : undefined }}>
            {design.signs.map((sign, i) => {
              const own = inked[i], name = own?.name ?? (sign.startsWith('Principal') ? school.principal : null)
              return (
                <Fragment key={i}>
                  <div style={{ width: 150 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {room > 0 && <div style={{ height: room, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>{own && <img src={own.src} alt="" style={{ maxWidth: SIGNATURE.width, maxHeight: SIGNATURE.height }} />}</div>}
                    <div style={{ paddingTop: 4, textAlign: 'center', borderTop: needsLine(sign) && sign ? `0.75px solid ${INK}` : undefined }}>{name && <strong style={{ display: 'block' }}>{name}</strong>}{sign}</div>
                  </div>
                  {foot && !i && mark}
                </Fragment>
              )
            })}
            {foot && design.signs.length === 1 && <div style={{ width: 150 }} />}
          </div>
        </div>
      </foreignObject>
    </svg>
  )
}
