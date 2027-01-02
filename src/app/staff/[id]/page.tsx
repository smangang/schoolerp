import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, today } from '@/lib/dates'
import { fileLabels } from '@/lib/homework'
import { CONTRACT_LABEL, TEACHER_LEVEL_LABEL } from '@/lib/payroll'
import { getTimings } from '@/lib/timing-data'
import { schoolHours } from '@/lib/timings'
import { cn } from '@/lib/utils'
import { DOCUMENT_LABEL, EDUCATION_LABEL, experience, monthsWorked, spell, validity } from '@/lib/staff-details'
import { getBackground } from '../data'
import { DocumentEntry, EducationEntry, JobEntry, PaperLinks } from './entry-forms'
import { openRecord, RecordFrame } from './frame'

export const metadata: Metadata = { title: 'Staff record' }

type Facts = [label: string, value: string | null | undefined][]
const filled = (facts: Facts) => facts.filter(([, value]) => value)
const empty = 'rounded-lg border border-dashed border-input p-6 text-muted-foreground'

function FactList({ id, title, facts }: { id: string; title: string; facts: Facts }) {
  const shown = filled(facts)
  return shown.length > 0 && (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-xl font-bold">{title}</h2>
      {/* The lines between the rows: each one draws its own above, and the first row's are cut off. */}
      <div className="overflow-hidden rounded-lg border bg-card">
        <dl className="-mt-px grid md:grid-cols-2">
          {shown.map(([label, value]) => <div key={label} className="grid min-w-0 grid-cols-[9.5rem_1fr] gap-4 border-t px-5 py-2.5"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 font-semibold break-words whitespace-pre-line">{value}</dd></div>)}
        </dl>
      </div>
    </section>
  )
}

/** A table with headings. On a phone every row becomes a block, and each cell brings its own heading. */
function Entries({ label, heads, own, children }: { label: string; heads: readonly string[]; own: boolean; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <table aria-labelledby={label} className="w-full text-left max-md:block">
        <thead className="border-b bg-muted max-md:hidden"><tr>{heads.map((head) => <th key={head} scope="col" className="px-4 py-2.5 font-semibold">{head}</th>)}{!own && <th scope="col"><span className="sr-only">Change or remove</span></th>}</tr></thead>
        <tbody className="divide-y max-md:block">{children}</tbody>
      </table>
    </div>
  )
}
/** One cell for each heading. The first names the entry. */
const cellsOf = (heads: readonly string[], values: React.ReactNode[]) => heads.map((head, i) => {
  const value = values[i]
  return (
    <td key={head} className={cn('align-top break-words max-md:block md:px-4 md:py-3', i === 0 && 'font-semibold', !value && 'max-md:hidden')}>
      {i > 0 && <span className="text-muted-foreground md:hidden">{head}: </span>}{value || <span className="text-muted-foreground">–</span>}
    </td>
  )
})
const EDUCATION_HEADS = ['Level', 'Degree or exam', 'Subjects', 'College or board', 'Year', 'Result', 'Papers']
const JOB_HEADS = ['Job', 'School or employer', 'From', 'To', 'How long', 'Work done', 'Papers']
const DOCUMENT_HEADS = ['Document', 'About it', 'Number', 'Valid until', 'Files']

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [{ person, own }, { education, jobs, documents }, timings] = await Promise.all([openRecord(id), getBackground(id), getTimings()])
  const now = today(), teaching = person.kind === 'Teaching', worked = experience(person, jobs, now)
  const file = (path: string) => `/staff/${id}/files/${path.split('/').pop()}`
  const photo = documents.filter(({ kind }) => kind === 'Photo').flatMap(({ file_paths }) => file_paths).find((path) => !path.endsWith('.pdf'))
  const job: Facts = [
    ['Job', person.job_title], ['Department', person.department], ['Employed as', CONTRACT_LABEL[person.contract]], ['Hours of work', person.work_hours ?? schoolHours(timings, now)],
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
  const bare = [...education.filter(({ file_paths }) => !file_paths.length).map(({ name }) => name), ...jobs.filter(({ file_paths }) => !file_paths.length).map(({ employer }) => employer)]
  // Their own record has no buttons, so there the row is made here.
  const plain = (key: string, cells: React.ReactNode) => <tr key={key} className="max-md:block max-md:px-5 max-md:py-3">{cells}</tr>
  return (
    <RecordFrame person={person} own={own} tab="" photo={photo && file(photo)}>
      <div className="space-y-4">
        {!own && <Link href={`/staff/${id}/edit`} className={buttonVariants({ variant: 'outline' })}>Change details</Link>}
        {missing.length > 0 && <p className="text-muted-foreground">Not filled in yet: {missing.join(', ')}.</p>}
        {bare.length > 0 && <p className="text-wait">Papers not attached yet: {bare.join(', ')}</p>}
      </div>
      <FactList id="job" title="Job" facts={job} />
      <FactList id="person" title="Person" facts={private_} />

      {(!own || education.length > 0) && (
        <section aria-labelledby="education" className="space-y-4">
          <h2 id="education" className="text-xl font-bold">Education and training</h2>
          {education.length ? (
            <Entries label="education" heads={EDUCATION_HEADS} own={own}>
              {education.map((one) => {
                const level = EDUCATION_LABEL[one.level], cells = cellsOf(EDUCATION_HEADS, [
                  level, (one.name !== level || one.number) && <>{one.name !== level && one.name}{one.number && <span className="block text-muted-foreground">No. {one.number}</span>}</>,
                  one.subjects, one.institute, one.year, one.result, <PaperLinks key="papers" employee={id} table="staff_education" paths={one.file_paths} />,
                ])
                return own ? plain(one.id, cells) : <EducationEntry key={one.id + one.file_paths.join()} employee={id} saved={one} cells={cells} columns={EDUCATION_HEADS.length + 1} />
              })}
            </Entries>
          ) : <p className={empty}>Nothing yet. Add {teaching ? 'Class X and XII, degrees, the B.Ed., TET or CTET, and courses' : 'Class X, other exams and courses'}, each with its certificate or marksheet.</p>}
          {!own && <EducationEntry employee={id} />}
        </section>
      )}

      <section aria-labelledby="jobs" className="space-y-4">
        <h2 id="jobs" className="text-xl font-bold">Earlier jobs</h2>
        {jobs.length ? (
          <Entries label="jobs" heads={JOB_HEADS} own={own}>
            {jobs.map((one) => {
              const cells = cellsOf(JOB_HEADS, [<>{one.job_title}{teaching && !one.teaching && <span className="block font-normal text-muted-foreground">Not a teaching job</span>}</>, one.employer, formatDate(one.starts), formatDate(one.ends), spell(monthsWorked([one])), one.detail, <PaperLinks key="papers" employee={id} table="staff_jobs" paths={one.file_paths} />])
              return own ? plain(one.id, cells) : <JobEntry key={one.id + one.file_paths.join()} employee={id} teacher={teaching} now={now} saved={one} cells={cells} columns={JOB_HEADS.length + 1} />
            })}
          </Entries>
        ) : <p className={empty}>No earlier jobs noted. Each is added with its experience letter or certificate.</p>}
        {!own && <JobEntry employee={id} teacher={teaching} now={now} />}
      </section>

      <section aria-labelledby="documents" className="space-y-4">
        <h2 id="documents" className="text-xl font-bold">Documents</h2>
        {documents.length ? (
          <Entries label="documents" heads={DOCUMENT_HEADS} own={own}>
            {documents.map((one) => {
              const state = validity(one.valid_until, now)
              const cells = cellsOf(DOCUMENT_HEADS, [
                one.kind === 'Other' ? one.title : DOCUMENT_LABEL[one.kind], one.kind !== 'Other' && one.title, one.number && (one.kind === 'Aadhaar' ? `Ends in ${one.number}` : one.number),
                one.valid_until && <span className={state === 'over' ? 'font-semibold text-closed' : state === 'soon' ? 'font-semibold text-wait' : undefined}>{formatDate(one.valid_until)}{state && (state === 'over' ? ', ran out' : ', soon')}</span>,
                <span key="files" className="inline-flex flex-wrap gap-x-4">{fileLabels(one.file_paths).map(({ name, label }) => <a key={name} href={file(name)} target="_blank" className="text-primary underline underline-offset-4">{label}</a>)}</span>,
              ])
              return own ? plain(one.id, cells) : <DocumentEntry key={one.id + one.file_paths.join()} employee={id} kind={person.kind} saved={one} cells={cells} columns={DOCUMENT_HEADS.length + 1} />
            })}
          </Entries>
        ) : <p className={empty}>No documents yet. Add what belongs to no qualification or job, such as the photo, PAN card and appointment letter.</p>}
        {!own && <DocumentEntry employee={id} kind={person.kind} />}
      </section>

      <FactList id="bank" title="Bank and tax" facts={bank} />
      {person.note && <FactList id="note" title="Note" facts={[['Only HR and the super admin read it', person.note]]} />}
    </RecordFrame>
  )
}
