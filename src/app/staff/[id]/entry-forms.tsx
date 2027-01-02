'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { FilePicker, useFiles } from '@/components/file-picker'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import type { StaffKind } from '@/lib/payroll'
import { randomId } from '@/lib/random-id'
import { DOCUMENT_LABEL, documentKinds, EDUCATION, EDUCATION_LABEL, paperLabels, PAPER_HINT, PAPER_RULES, PAPERS, papersOf, type PaperTable, type DocumentKind, type Education, type EducationLevel, type Job, type StaffDocument } from '@/lib/staff-details'
import { useAction, type ActionOutcome } from '@/lib/use-action'
import { removeEntry, saveDocument, saveEducation, saveJob, type EntryTable } from './entry-actions'

type Save = (employee: string, id: string, isNew: boolean, form: FormData) => Promise<ActionOutcome>

/** Opens a form for a new entry, or for the one with the id `saved`, which can also be removed. */
function Entry({ employee, table, saved, name, cells, columns, add, save, prepare, onSaved, children }: {
  employee: string; table: EntryTable; saved?: string; name: string
  /** The cells of a saved entry. It is then a row of a table with this many columns, and its form opens in a row below. */
  cells?: React.ReactNode; columns?: number
  /** The words on the button for a new entry. */
  add: string
  save: Save
  /** Adds what the fields do not hold themselves, such as files. Returns what is wrong, or null. */
  prepare?: (data: FormData) => Promise<string | null>
  onSaved?: () => void
  children: (id: string, pending: boolean) => React.ReactNode
}) {
  const { message, pending, run } = useAction()
  const [open, setOpen] = useState(false)
  const [fresh, setFresh] = useState(randomId)
  const id = saved ?? fresh, link = 'underline underline-offset-4'
  const buttons = saved
    ? <><button type="button" aria-expanded={open} aria-label={`Change ${name}`} className={`text-primary ${link}`} onClick={() => setOpen(!open)}>Change</button>
      <button type="button" disabled={pending} aria-label={`Remove ${name}`} className={`text-destructive ${link}`} onClick={() => { if (window.confirm(`Remove ${name}? This cannot be undone.`)) run(() => removeEntry(employee, table, id)) }}>Remove</button></>
    : <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : add}</Button>
  const below = (
    <>
      {open && (
        <form key={id} className="mt-4 space-y-5 rounded-lg border bg-card p-5" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          run(async () => {
            const wrong = await prepare?.(data)
            return wrong ? { error: wrong } : save(employee, id, !saved, data)
          }, () => {
            onSaved?.()
            if (saved) setOpen(false)
            else setFresh(randomId())
          })
        }}>
          {children(id, pending)}
          <Button disabled={pending}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Save'}</Button>
        </form>
      )}
      {message && (open || saved || message.failed) && <div className="mt-3"><Message message={message} /></div>}
    </>
  )
  if (!cells) return <div>{buttons}{below}</div>
  return (
    <>
      <tr className="max-md:block max-md:px-5 max-md:py-3">{cells}<td className="align-top max-md:mt-1 max-md:block md:px-4 md:py-3"><div className="flex gap-4 md:justify-end">{buttons}</div></td></tr>
      {(open || message) && <tr className="border-t-0! max-md:block max-md:px-5"><td colSpan={columns} className="pb-4 max-md:block md:px-4">{below}</td></tr>}
    </>
  )
}

const pair = 'grid gap-5 sm:grid-cols-2'

/** The two lists of files that belong to a qualification or an earlier job. */
function usePapers(table: PaperTable, saved: string[] = []) {
  const [first, second] = Object.keys(PAPERS[table])
  const one = useFiles(papersOf(saved, first), PAPER_RULES, first), two = useFiles(papersOf(saved, second), PAPER_RULES, second)
  return {
    lists: [one, two],
    prepare: async (data: FormData) => {
      if (![one, two].some(({ kept, files }) => kept.length + files.length)) return table === 'staff_jobs' ? 'Attach the experience letter or a certificate.' : 'Attach the certificate or a marksheet.'
      return (await one.addTo(data)) ?? two.addTo(data)
    },
    onSaved: () => { one.setFiles([]); two.setFiles([]) },
  }
}

function Papers({ id, table, employee, lists, pending }: { id: string; table: PaperTable; employee: string; lists: ReturnType<typeof useFiles>[]; pending: boolean }) {
  return (
    <fieldset>
      <legend className="font-semibold">Papers, at least one file</legend>
      <div className={`${pair} mt-2 items-start`}>
        {Object.entries(PAPERS[table]).map(([slot, label], i) => (
          <div key={slot} className="min-w-0 space-y-3"><FilePicker id={`${id}-${slot}`} list={lists[i]} label={label} required hint={PAPER_HINT} folder={`/staff/${employee}/files`} pending={pending} /></div>
        ))}
      </div>
    </fieldset>
  )
}

/** The links in a table, or that nothing is attached yet. */
export const PaperLinks = ({ employee, table, paths }: { employee: string; table: PaperTable; paths: string[] }) => paths.length ? (
  <span className="flex flex-col items-start">{paperLabels(table, paths).map(({ name, label }) => <a key={name} href={`/staff/${employee}/files/${name}`} target="_blank" className="text-primary underline underline-offset-4">{label}</a>)}</span>
) : <span className="font-semibold text-wait">Not attached</span>

function EducationFields({ id, saved }: { id: string; saved?: Education }) {
  const [level, setLevel] = useState<EducationLevel | ''>(saved?.level ?? '')
  const school = level === 'ClassX' || level === 'ClassXII', test = level === 'EligibilityTest'
  return (
    <div className={pair}>
      <Field id={`${id}-level`} label="Kind">
        <Select id={`${id}-level`} name="level" required value={level} onChange={(event) => setLevel(event.target.value as EducationLevel)}>
          <option value="" disabled>Choose</option>
          {EDUCATION.map((one) => <option key={one} value={one}>{EDUCATION_LABEL[one]}</option>)}
        </Select>
      </Field>
      <Field id={`${id}-name`} label={school ? 'Name of the exam' : test ? 'Name of the test' : 'Degree or course'} optional={school}><Input id={`${id}-name`} name="name" defaultValue={saved?.name} placeholder={school ? 'HSLC' : test ? 'CTET Paper II' : 'B.Sc.'} maxLength={120} autoComplete="off" required={!school} /></Field>
      <Field id={`${id}-subjects`} label="Subjects" optional><Input id={`${id}-subjects`} name="subjects" defaultValue={saved?.subjects ?? ''} maxLength={200} autoComplete="off" /></Field>
      <Field id={`${id}-institute`} label="College, university or board" optional><Input id={`${id}-institute`} name="institute" defaultValue={saved?.institute ?? ''} maxLength={200} autoComplete="off" /></Field>
      <Field id={`${id}-year`} label="Year of passing" optional><Input id={`${id}-year`} name="year" inputMode="numeric" defaultValue={saved?.year ?? ''} maxLength={4} autoComplete="off" /></Field>
      <Field id={`${id}-result`} label="Marks, grade or division" optional><Input id={`${id}-result`} name="result" defaultValue={saved?.result ?? ''} placeholder="62%" maxLength={40} autoComplete="off" /></Field>
      <Field id={`${id}-number`} label="Certificate or roll number" optional><Input id={`${id}-number`} name="number" defaultValue={saved?.number ?? ''} maxLength={60} autoComplete="off" /></Field>
    </div>
  )
}

interface Row { cells?: React.ReactNode; columns?: number }

/** Like all entries here, it needs a key made of the saved files, because it keeps its own list of them. */
export function EducationEntry({ employee, saved, ...row }: { employee: string; saved?: Education } & Row) {
  const { lists, ...papers } = usePapers('staff_education', saved?.file_paths)
  return (
    <Entry {...row} {...papers} employee={employee} table="staff_education" saved={saved?.id} name={saved?.name ?? ''} add="Add a qualification" save={saveEducation}>
      {(id, pending) => <><EducationFields id={id} saved={saved} /><Papers id={id} table="staff_education" employee={employee} lists={lists} pending={pending} /></>}
    </Entry>
  )
}

export function JobEntry({ employee, teacher, now, saved, ...row }: { employee: string; teacher: boolean; now: string; saved?: Job } & Row) {
  const { lists, ...papers } = usePapers('staff_jobs', saved?.file_paths)
  return (
    <Entry {...row} {...papers} employee={employee} table="staff_jobs" saved={saved?.id} name={saved ? `${saved.job_title}, ${saved.employer}` : ''} add="Add an earlier job" save={saveJob}>
      {(id, pending) => (
        <>
          <div className={pair}>
            <Field id={`${id}-employer`} label="School or employer"><Input id={`${id}-employer`} name="employer" defaultValue={saved?.employer} maxLength={200} autoComplete="off" required /></Field>
            <Field id={`${id}-job`} label="Job"><Input id={`${id}-job`} name="job_title" defaultValue={saved?.job_title} maxLength={80} autoComplete="off" required /></Field>
            <Field id={`${id}-starts`} label="First day"><Input id={`${id}-starts`} name="starts" type="date" max={now} defaultValue={saved?.starts} required /></Field>
            <Field id={`${id}-ends`} label="Last day"><Input id={`${id}-ends`} name="ends" type="date" max={now} defaultValue={saved?.ends} required /></Field>
          </div>
          <Field id={`${id}-detail`} label={teacher ? 'Classes and subjects taught' : 'What the work was'} optional><Input id={`${id}-detail`} name="detail" defaultValue={saved?.detail ?? ''} maxLength={300} autoComplete="off" /></Field>
          <label className="flex items-center gap-3"><input type="checkbox" name="teaching" defaultChecked={saved?.teaching ?? teacher} className="size-5 shrink-0 accent-primary" />This was a teaching job</label>
          <Papers id={id} table="staff_jobs" employee={employee} lists={lists} pending={pending} />
        </>
      )}
    </Entry>
  )
}

function DocumentFields({ id, employee, kind: staff, saved, pending, list }: { id: string; employee: string; kind: StaffKind; saved?: StaffDocument; pending: boolean; list: ReturnType<typeof useFiles> }) {
  const [kind, setKind] = useState<DocumentKind | ''>(saved?.kind ?? '')
  const aadhaar = kind === 'Aadhaar'
  return (
    <>
      <div className={pair}>
        <Field id={`${id}-kind`} label="Document">
          <Select id={`${id}-kind`} name="kind" required value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)}>
            <option value="" disabled>Choose</option>
            {documentKinds(staff, saved?.kind).map((one) => <option key={one} value={one}>{DOCUMENT_LABEL[one]}</option>)}
          </Select>
        </Field>
        <Field id={`${id}-title`} label={kind === 'Other' ? 'What it is' : 'More about it'} optional={kind !== 'Other'}><Input id={`${id}-title`} name="title" defaultValue={saved?.title ?? ''} placeholder={kind === 'Degree' ? 'B.Ed. marksheet' : undefined} maxLength={120} autoComplete="off" required={kind === 'Other'} /></Field>
        {kind !== 'Photo' && <Field id={`${id}-number`} label={aadhaar ? 'Last 4 digits' : 'Number on it'} optional hint={aadhaar ? 'Never the whole number. Attach a masked copy if you can.' : undefined}><Input id={`${id}-number`} name="number" inputMode={aadhaar ? 'numeric' : undefined} defaultValue={saved?.number ?? ''} maxLength={aadhaar ? 4 : 60} autoComplete="off" aria-describedby={aadhaar ? `${id}-number-hint` : undefined} /></Field>}
        {kind !== 'Photo' && !aadhaar && <Field id={`${id}-valid`} label="Valid until" optional><Input id={`${id}-valid`} name="valid_until" type="date" defaultValue={saved?.valid_until ?? ''} /></Field>}
      </div>
      <FilePicker id={`${id}-picker`} list={list} label="Photos or PDFs of it" required hint={PAPER_HINT} folder={`/staff/${employee}/files`} pending={pending} />
    </>
  )
}

export function DocumentEntry({ employee, kind, saved, ...row }: { employee: string; kind: StaffKind; saved?: StaffDocument } & Row) {
  const list = useFiles(saved?.file_paths, PAPER_RULES)
  return (
    <Entry {...row} employee={employee} table="staff_documents" saved={saved?.id} name={saved ? (saved.title ?? DOCUMENT_LABEL[saved.kind]) : ''} add="Add a document" save={saveDocument} prepare={list.addTo} onSaved={() => list.setFiles([])}>
      {(id, pending) => <DocumentFields id={id} employee={employee} kind={kind} saved={saved} pending={pending} list={list} />}
    </Entry>
  )
}
