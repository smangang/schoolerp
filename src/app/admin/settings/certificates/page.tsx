import type { Metadata } from 'next'
import Link from 'next/link'
import { getSignaturePictures, getSigning, getStoredDesigns } from '@/app/admin/students/certificates/data'
import { CertificatePreview } from '@/components/certificate-preview'
import { DEFAULT_DESIGNS, STYLES } from '@/lib/certificate-design'
import { CERTIFICATE_LABEL, CERTIFICATE_TYPES } from '@/lib/certificates'
import { assetUrl } from '@/lib/cms'
import { getPreviewSchool } from './data'

export const metadata: Metadata = { title: 'Certificate designs' }

export default async function CertificateDesignsPage() {
  const [stored, school, { signatures, kinds }] = await Promise.all([getStoredDesigns(), getPreviewSchool(), getSigning()])
  const pictures = kinds.length ? await getSignaturePictures(signatures) : null
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Certificate designs</h1>
      <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">Each kind has its own look and wording. Certificates already given keep the design they were made with. <Link href="/admin/students/certificates/signatures" className="text-primary underline underline-offset-4">Signatures</Link> are switched on and off for each kind.</p>
      <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {CERTIFICATE_TYPES.map((type) => {
          const design = stored[type] ?? DEFAULT_DESIGNS[type]
          return (
            <li key={type}>
              <Link href={`/admin/settings/certificates/${type.toLowerCase()}`} className="group block rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
                <span className="grid h-72 place-items-center rounded-lg bg-muted p-4"><CertificatePreview type={type} design={design} school={school} background={design.background && assetUrl(design.background)} signatures={kinds.includes(type) ? pictures : null} className="max-h-64 max-w-full shadow-sm" /></span>
                <span className="mt-2 block font-semibold text-primary underline underline-offset-4">{CERTIFICATE_LABEL[type]}</span>
                <span className="text-muted-foreground">{design.background ? 'Your own background' : STYLES[design.style].name}{stored[type] ? '' : ', as supplied'}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
