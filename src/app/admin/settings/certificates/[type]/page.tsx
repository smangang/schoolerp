import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSignaturePictures, getSigning, getStoredDesigns } from '@/app/admin/students/certificates/data'
import { DEFAULT_DESIGNS } from '@/lib/certificate-design'
import { CERTIFICATE_LABEL, CERTIFICATE_TYPES } from '@/lib/certificates'
import { getPreviewSchool } from '../data'
import { DesignForm } from './design-form'

export const metadata: Metadata = { title: 'Certificate design' }

export default async function CertificateDesignPage({ params }: { params: Promise<{ type: string }> }) {
  const { type: asked } = await params
  const type = CERTIFICATE_TYPES.find((known) => known.toLowerCase() === asked)
  if (!type) notFound()
  const [stored, school, { signatures, kinds }] = await Promise.all([getStoredDesigns(), getPreviewSchool(), getSigning()])
  const pictures = kinds.includes(type) ? await getSignaturePictures(signatures) : null
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/settings/certificates" className="text-primary underline underline-offset-4">All designs</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">{CERTIFICATE_LABEL[type]}</h1>
      <DesignForm type={type} saved={stored[type] ?? DEFAULT_DESIGNS[type]} changed={Boolean(stored[type])} school={school} signatures={pictures} />
    </main>
  )
}
