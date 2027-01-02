import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { fileLabels } from '@/lib/homework'
import { CONTRACT_LABEL, TEACHER_LEVEL_LABEL } from '@/lib/payroll'
import { DOCUMENT_LABEL, EDUCATION_LABEL, experience, monthsWorked, spell, validity } from '@/lib/staff-details'
import { getBackground } from '../data'
import { DocumentEntry, EducationEntry, JobEntry } from './entry-forms'
import { openRecord, RecordFrame } from './frame'

export const metadata: Metadata = { title: 'Staff record' }

type Facts = [label: string, value: string | null | undefined][]
const filled = (facts: Facts) => facts.filter(([, value]) => value)
const card = 'divide-y rounded-lg border bg-card'
const empty = 'rounded-lg border border-dashed border-input p-6 text-muted-foreground'

function FactList({ id, title, facts }: { id: string; title: string; facts: Facts }) {
  const shown = filled(facts)
  return shown.length > 0 && (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-xl font-bold">{title}</h2>
      <dl className="grid gap-x-8 gap-y-3 rounded-lg border bg-card px-5 py-4 sm:grid-cols-2">
        {shown.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words whitespace-pre-line">{value}</dd></div>)}
      </dl>
    </section>
  )
}

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [{ person, own }, { education, jobs, documents }] = await Promise.all([openRecord(id), getBackground(id)])
  const now = today(), teaching = person.kind === 'Teaching', worked = experience(person, jobs, now)
  const file = (path: string) => `/staff/${id}/files/${path.split('/').pop()}`
  const photo = documents.filter(({ kind }) => kind === 'Photo').flatMap(({ file_paths }) => file_paths).find((path) => !path.endsWith('.pdf'))
  const job: Facts = [
    ['Job', person.job_title], ['Department', person.department], ['Employed as', CONTRACT_LABEL[person.contract]], ['Hours of work', person.work_hours],
    ['Joined on', formatDate(person.joined_on)], ['Last day of work', person.left_on && formatDate(person.left_on)],
    ['Highest qualification', person.qualification], ...(teaching ? [['Teaches as', person.teacher_level && TEACHER_LEVEL_LABEL[person.teacher_level]], ['Subjects', person.teaches]] as Facts : []),
    [teaching ? 'Teaching experience' : 'Experience', `${spell(worked.total)}${worked.total > worked.here ? `, ${spell(worked.here)} of it here` : ''}`],
  ]
  const private_: Facts = [
    ['Phone', person.phone], ['Email', person.email], ['Date of birth', person.birth_date && formatDate(person.birth_date)], ['Gender', person.gender], ['Father, mother or spouse', person.relative_name], ['Marital status', person.marital_status],
    ['Blood group', person.blood_group], ['Call in an emergency', person.emergency_contact], ['Address', person.address], ['Permanent address', person.home_address],
  ]
  const bank: Facts = [['Account number', person.bank_account], ['IFSC', person.bank_ifsc], ['Bank', person.bank_name], ['PAN', person.pan], ['UAN for Provident Fund', person.uan]]
  // What someone who never left, and lives at home, has no answer for is not missing.
  const missing = [...job, ...private_, ...bank].filter(([label, value]) => !value && !['Last day of work', 'Permanent address', 'UAN for Provident Fund'].includes(label)).map(([label]) => label)
  const row = 'px-5 py-3 break-words'
  return (
    <RecordFrame person={person} own={own} tab="" photo={photo && file(photo)}>
      <div className="space-y-4">
        {!own && <Link href={`/staff/${id}/edit`} className={buttonVariants({ variant: 'outline' })}>Change details</Link>}
        {missing.length > 0 && <p className="text-muted-foreground">Not filled in yet: {missing.join(', ')}.</p>}
      </div>
      <FactList id="job" title="Job" facts={job} />
      <FactList id="person" title="Person" facts={private_} />

      {(teaching || education.length > 0) && (
        <section aria-labelledby="education" className="space-y-4">
          <h2 id="education" className="text-xl font-bold">Education and training</h2>
          {education.length ? (
            <ul className={card}>
              {education.map((one) => (
                <li key={one.id} className={row}>
                  <p className="flex flex-wrap justify-between gap-x-6"><span className="font-semibold">{one.name}{one.subjects && `, ${one.subjects}`}</span>{one.year && <span>{one.year}</span>}</p>
                  <p className="text-muted-foreground">{[one.name !== EDUCATION_LABEL[one.level] && EDUCATION_LABEL[one.level], one.institute, one.result, one.number && `No. ${one.number}`].filter(Boolean).join(', ')}</p>
                  {!own && <EducationEntry employee={id} saved={one} />}
                </li>
              ))}
            </ul>
          ) : <p className={empty}>Nothing yet. Add degrees, the B.Ed., TET or CTET, and courses.</p>}
          {!own && <EducationEntry employee={id} />}
        </section>
      )}

      <section aria-labelledby="jobs" className="space-y-4">
        <h2 id="jobs" className="text-xl font-bold">Earlier jobs</h2>
        {jobs.length ? (
          <ul className={card}>
            {jobs.map((one) => (
              <li key={one.id} className={row}>
                <p className="flex flex-wrap justify-between gap-x-6"><span className="font-semibold">{one.job_title}, {one.employer}</span><span>{spell(monthsWorked([one]))}</span></p>
                <p className="text-muted-foreground">{formatDate(one.starts)} to {formatDate(one.ends)}{one.detail && `. ${one.detail}`}{teaching && !one.teaching && '. Not a teaching job'}</p>
                {!own && <JobEntry employee={id} teacher={teaching} now={now} saved={one} />}
              </li>
            ))}
          </ul>
        ) : <p className={empty}>No earlier jobs noted.</p>}
        {!own && <JobEntry employee={id} teacher={teaching} now={now} />}
      </section>

      <section aria-labelledby="documents" className="space-y-4">
        <h2 id="documents" className="text-xl font-bold">Documents</h2>
        {documents.length ? (
          <ul className={card}>
            {documents.map((one) => {
              const state = validity(one.valid_until, now)
              return (
                <li key={one.id} className={row}>
                  <p className="font-semibold">{one.kind === 'Other' ? one.title : DOCUMENT_LABEL[one.kind]}{one.kind !== 'Other' && one.title && <span className="font-normal">, {one.title}</span>}</p>
                  {(one.number || one.valid_until) && <p className="text-muted-foreground">{one.number && (one.kind === 'Aadhaar' ? `Ends in ${one.number}` : `No. ${one.number}`)}{one.number && one.valid_until && '. '}{one.valid_until && <span className={state === 'over' ? 'font-semibold text-closed' : state === 'soon' ? 'font-semibold text-wait' : undefined}>{state === 'over' ? 'Ran out on' : 'Valid until'} {formatDate(one.valid_until)}</span>}</p>}
                  <p className="flex flex-wrap gap-x-5">{fileLabels(one.file_paths).map(({ name, label }) => <a key={name} href={file(name)} target="_blank" className="text-primary underline underline-offset-4">{label}</a>)}</p>
                  {!own && <DocumentEntry key={one.file_paths.join()} employee={id} kind={person.kind} saved={one} />}
                </li>
              )
            })}
          </ul>
        ) : <p className={empty}>No documents yet. Add photos or PDFs of the originals, so that they are at hand later.</p>}
        {!own && <DocumentEntry employee={id} kind={person.kind} />}
      </section>

      <FactList id="bank" title="Bank and tax" facts={bank} />
      {person.note && <FactList id="note" title="Note" facts={[['Only HR and the super admin read it', person.note]]} />}
    </RecordFrame>
  )
}
