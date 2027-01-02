import { getSigning } from '@/app/admin/students/certificates/data'
import { CertificatesPdf, readShared } from '@/app/admin/students/certificates/certificate-pdf'
import { checkDesign, SAMPLE, SAMPLE_DATE } from '@/lib/certificate-design'
import { CERTIFICATE_TYPES } from '@/lib/certificates'
import { detectFileType } from '@/lib/file-type'
import { pdfResponse, type PdfImage } from '@/lib/pdf'

/** A test print of a design that need not be saved. The middleware lets only the super admin in. */
export async function POST(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type: asked } = await params, form = await request.formData()
  const type = CERTIFICATE_TYPES.find((known) => known.toLowerCase() === asked)
  if (!type) return new Response('Not found', { status: 404 })
  let sent: unknown
  try { sent = JSON.parse(String(form.get('design'))) } catch { return new Response('Not a design', { status: 400 }) }
  const checked = checkDesign(type, sent)
  if ('error' in checked) return new Response(checked.error, { status: 400 })
  const { design } = checked, file = form.get('background')
  let picture: PdfImage | null = null
  if (file instanceof File && file.size) {
    const data = Buffer.from(await file.arrayBuffer()), format = detectFileType(data)?.ext
    if (format === 'jpg' || format === 'png') picture = { data, format }
  }
  const shown = picture ? { ...design, background: 'sent' } : design
  const { signatures: all, kinds } = await getSigning(), signatures = kinds.includes(type) ? all : null
  const shared = await readShared([design], [signatures], picture ? ['sent', picture] : undefined)
  return pdfResponse(<CertificatesPdf sheets={[{ type, serial_no: '2027/001', issued_date: SAMPLE_DATE, details: SAMPLE[type], design: shown, cancelled: false, photo: null, signatures }]} shared={shared} />, 'example')
}
