import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { DOCUMENTS, isUuid, type AdmissionDocument, type AdmissionStatus } from '@/lib/admission-form'
import { formatDate, formatDateTime } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { ProgressForm } from './progress-form'

export const metadata: Metadata = { title: 'Application' }

interface Admission {
  id: string
  reference_no: string
  applicant_name: string
  dob: string | null
  gender: string | null
  previous_school: string | null
  parent_name: string
  phone: string
  email: string | null
  address: string | null
  documents_json: AdmissionDocument[]
  status: AdmissionStatus
  office_note: string | null
  created_at: string
  classes: { name: string } | null
  students: { id: string } | null
}

export default async function AdmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const { data } = await (await createClient()).from('admissions').select('*, classes(name), students(id)').eq('id', id).maybeSingle<Admission>()
  if (!data) notFound()
  const canDelete = (await getSession())?.role === 'super_admin'

  const details: [string, React.ReactNode][] = [
    ['Applying for', data.classes?.name],
    ['Date of birth', data.dob && formatDate(data.dob)],
    ['Gender', data.gender],
    ['Previous school', data.previous_school],
    ['Parent or guardian', data.parent_name],
    ['Phone', <a key="phone" href={`tel:${data.phone.replace(/[^\d+]/g, '')}`} className="text-primary underline underline-offset-4">{data.phone}</a>],
    ['Email', data.email && <a href={`mailto:${data.email}`} className="break-all text-primary underline underline-offset-4">{data.email}</a>],
    ['Address', data.address && <span className="whitespace-pre-line">{data.address}</span>],
  ]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/admissions" className="text-primary underline underline-offset-4">All admissions</Link>
      <h1 className="mt-3 text-3xl font-bold break-words">{data.applicant_name}</h1>
      <p className="text-muted-foreground">{data.reference_no}, received {formatDateTime(data.created_at)}</p>
      <div className="mt-8 grid gap-x-14 gap-y-10 md:grid-cols-[1fr_20rem]">
        <div className="space-y-10">
          <dl className="divide-y border-y">
            {details.map(([label, value]) => value && (
              <div key={label} className="grid gap-x-6 py-2.5 sm:grid-cols-[11rem_1fr]">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <section>
            <h2 className="mb-3 text-xl font-bold">Documents</h2>
            {data.documents_json.length ? (
              <ul className="space-y-2">
                {data.documents_json.map((document, i) => (
                  <li key={document.path}>
                    <a href={`/admin/admissions/${data.id}/documents/${i}`} target="_blank" rel="noreferrer" className="font-semibold text-primary underline underline-offset-4">
                      {DOCUMENTS.find(({ key }) => key === document.key)?.label ?? 'Document'}
                    </a>{' '}
                    <span className="text-muted-foreground">({Math.max(1, Math.round(document.size / 1024))} KB)</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted-foreground">The family did not attach any documents.</p>}
          </section>
        </div>
        <div className="space-y-6">
          {data.students ? (
            <Link href={`/admin/students/${data.students.id}`} className={buttonVariants({ variant: 'outline' })}>Open the student record</Link>
          ) : data.status === 'Approved' && (
            <Link href={`/admin/students/new?admission=${data.id}`} className={buttonVariants()}>Add as a student</Link>
          )}
          <ProgressForm id={data.id} name={data.applicant_name} status={data.status} note={data.office_note ?? ''} canDelete={canDelete} />
        </div>
      </div>
    </main>
  )
}
