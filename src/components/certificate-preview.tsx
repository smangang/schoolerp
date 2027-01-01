import { designColors, frame, MARGINS, needsLine, paperSize, SAMPLE, SAMPLE_DATE, textSizes, wordingLines, type Design } from '@/lib/certificate-design'
import { transferLines, type CertificateType } from '@/lib/certificates'
import { formatDate } from '@/lib/dates'

export interface PreviewSchool { name: string; address: string; affiliation: string | null; principal: string | null; logo: string | null; colors: { main: string; accent: string } }

const INK = '#14203f'

/** A certificate with an invented student, drawn in the PDF's points and scaled to the place it has. certificate-pdf.tsx prints the same. Change both together. */
export function CertificatePreview({ type, design, school, background, className }: { type: CertificateType; design: Design; school: PreviewSchool; background: string | null; className?: string }) {
  const { width, height } = paperSize(design), { x, y } = MARGINS[design.style], colors = designColors(design, school.colors)
  const details = SAMPLE[type], transfer = type === 'TC', { centred } = design, sizes = textSizes(design), align = centred ? 'center' : 'left'
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Example: ${design.title}`} className={className} style={{ background: '#fff' }}>
      {background ? <image href={background} width={width} height={height} preserveAspectRatio="none" />
        : frame(design, colors).map(({ d, fill, stroke, width, opacity }, i) => <path key={i} d={d} fill={fill ?? 'none'} stroke={stroke} strokeWidth={width} opacity={opacity} />)}
      {design.watermark && school.logo && <image href={school.logo} x={width / 2 - 130} y={height / 2 - 130} width={260} height={260} opacity={0.08} />}
      <foreignObject width={width} height={height}>
        <div style={{ boxSizing: 'border-box', width, height, padding: `${y}px ${x}px`, display: 'flex', flexDirection: 'column', overflow: 'hidden', color: INK, fontSize: 10, lineHeight: 1.45 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: centred ? 'center' : 'flex-start', paddingBottom: 8, borderBottom: design.style === 'plain' && !background ? `2px solid ${colors.main}` : undefined }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {design.logo && school.logo && <img src={school.logo} alt="" style={{ width: 48, height: 48, objectFit: 'contain' }} />}
            <div style={{ textAlign: align, maxWidth: centred ? width - 2 * x - 190 : undefined }}>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{school.name}</div>
              <div>{school.address}</div>
              {school.affiliation && <div>{school.affiliation}</div>}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
            <span>No. 2027/001</span>
            <span style={{ display: 'grid', justifyItems: 'end', gap: 6 }}>Date: {formatDate(SAMPLE_DATE)}{design.photo && <span style={{ display: 'grid', placeItems: 'center', width: 64, height: 80, background: '#dfe5f0' }}>Photo</span>}</span>
          </div>
          <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: centred ? 'center' : 'flex-start', overflowWrap: 'anywhere' }}>
            <div style={{ fontSize: transfer ? 20 : sizes.title, fontWeight: 700, color: colors.main, textAlign: 'center', lineHeight: 1.2, marginTop: transfer ? 4 : centred ? 0 : 50 }}>{design.title}</div>
            {transfer ? (
              <div style={{ marginTop: 6 }}>
                {transferLines(details).map(({ label, value }, i) => <div key={label} style={{ display: 'grid', gridTemplateColumns: '18px 205px 1fr', gap: 8, borderBottom: '0.5px solid #8391b3', padding: '4px 0' }}><span>{i + 1}.</span><span>{label}</span><strong>{value}</strong></div>)}
                <div style={{ marginTop: 8 }}>The details above are taken from the records of the school.</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: sizes.gap, marginTop: centred ? 14 : 36, padding: centred ? (design.landscape ? '0 90px' : '0 30px') : 0 }}>
                {wordingLines(design.wording, details, SAMPLE_DATE).map(({ text, large }, i) => <div key={i} style={{ textAlign: large ? 'center' : align, fontSize: large ? sizes.name : sizes.body, fontWeight: large ? 700 : 400, lineHeight: large ? 1.25 : 1.6 }}>{text}</div>)}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
            {design.signs.map((sign, i) => <div key={i} style={{ width: 150, paddingTop: 4, textAlign: 'center', borderTop: needsLine(sign) && sign ? `0.75px solid ${INK}` : undefined }}>{sign.startsWith('Principal') && school.principal && <strong style={{ display: 'block' }}>{school.principal}</strong>}{sign}</div>)}
          </div>
        </div>
      </foreignObject>
    </svg>
  )
}
