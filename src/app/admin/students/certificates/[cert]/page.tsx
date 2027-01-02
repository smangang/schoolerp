import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { wordingLines } from '@/lib/certificate-design'
import { readSignatures, signKey } from '@/lib/certificate-signatures'
import { CERTIFICATE_LABEL, transferLines } from '@/lib/certificates'
import { formatDate } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { getCertificate } from '../data'
import { CancelCertificate } from './cancel-certificate'

export const metadata: Metadata = { title: 'Certificate' }

export default async function CertificatePage({ params }: { params: Promise<{ cert: string }> }) {
  const [certificate, session] = await Promise.all([getCertificate((await params).cert), getSession()])
  if (!certificate) notFound()
  const { id, type, details } = certificate, kept = readSignatures(certificate.signatures)
  const signed = !certificate.cancelled_at && certificate.design.signs.some((sign) => kept?.[signKey(sign)])
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/admin/students/${certificate.student_id}`} className="text-primary underline underline-offset-4">{details.name}</Link>
      <h1 className="mt-3 mb-1 text-3xl font-bold">{CERTIFICATE_LABEL[type]} {certificate.serial_no}</h1>
      <p className="mb-6 text-muted-foreground">{formatDate(certificate.issued_date)}, made by {certificate.issuer?.full_name}</p>
      {certificate.cancelled_at && <p className="mb-6 max-w-2xl border-l-4 border-closed bg-card px-4 py-3"><strong className="text-destructive">Cancelled</strong> on {formatDate(certificate.cancelled_at)}: {certificate.cancel_reason}</p>}
      <div className="max-w-2xl rounded-lg border bg-card">
        {type === 'TC' ? (
          <dl className="divide-y">
            {transferLines(details).map(({ label, value }) => <div key={label} className="grid gap-x-6 px-4 py-2 sm:grid-cols-2"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words">{value || <span className="text-muted-foreground">Left empty</span>}</dd></div>)}
          </dl>
        ) : <div className="space-y-4 px-5 py-4">{wordingLines(certificate.design.wording, details, certificate.issued_date).map(({ text, large }, i) => <p key={i} className={large ? 'text-xl font-bold' : undefined}>{text}</p>)}</div>}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <a href={`/admin/students/certificates/${id}/pdf`} target="_blank" className={buttonVariants()}>Print certificate</a>
        {signed && <a href={`/admin/students/certificates/${id}/pdf?signatures=off`} target="_blank" className="text-primary underline underline-offset-4">Print without signatures</a>}
      </div>
      {certificate.batch && <p className="mt-4"><Link href={`/admin/students/certificates?batch=${certificate.batch}`} className="text-primary underline underline-offset-4">See all that were made together</Link></p>}
      {session?.role === 'super_admin' && !certificate.cancelled_at && <CancelCertificate id={id} transfer={type === 'TC'} />}
    </main>
  )
}
