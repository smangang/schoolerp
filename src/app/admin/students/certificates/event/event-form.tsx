'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { AWARDS, CERTIFICATE_FIELDS, MAX_FIELD } from '@/lib/certificates'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { issueEventCertificates } from '../actions'

export interface SectionStudents { id: string; name: string; students: { id: string; name: string; no: string }[] }
const ALL_TAKE_PART = AWARDS[AWARDS.length - 1]

export function EventForm({ sections, today }: { sections: SectionStudents[]; today: string }) {
  const { message, pending, run } = useAction()
  const [batch] = useState(randomId)
  const [ids] = useState(() => new Map<string, string>())
  const [section, setSection] = useState(sections[0].id)
  // By student, over all sections. Empty means no certificate.
  const [awards, setAwards] = useState<Record<string, string>>({})
  const here = sections.find(({ id }) => id === section) ?? sections[0]
  const chosen = sections.flatMap(({ name, students }) => students.filter(({ id }) => awards[id]?.trim()).map((student) => ({ ...student, place: name })))
  const idOf = (student: string) => { if (!ids.has(student)) ids.set(student, randomId()); return ids.get(student)! }
  const suggestions = CERTIFICATE_FIELDS.Event.find(({ key }) => key === 'event')!.suggestions!
  return (
    <form className="space-y-8" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => issueEventCertificates(batch, Object.fromEntries(chosen.map(({ id }) => [id, idOf(id)])), Object.fromEntries(chosen.map(({ id }) => [id, awards[id]])), data))
    }}>
      <div className="grid items-start gap-5 sm:grid-cols-[1fr_14rem]">
        <Field id="event" label="Event" hint="As it reads after “for first place in”, such as: the inter-class quiz">
          <Input id="event" name="event" list="event-list" required maxLength={MAX_FIELD} autoComplete="off" aria-describedby="event-hint" />
          <datalist id="event-list">{suggestions.map((value) => <option key={value} value={value} />)}</datalist>
        </Field>
        <Field id="event_date" label="Date of the event" optional><Input id="event_date" name="event_date" type="date" defaultValue={today} /></Field>
      </div>

      <section aria-labelledby="students">
        <h2 id="students" className="mb-3 text-xl font-bold">Students</h2>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5"><label htmlFor="section" className="font-semibold">Class and section</label><Select id="section" value={section} onChange={(event) => setSection(event.target.value)}>{sections.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</Select></div>
          <Button type="button" variant="outline" onClick={() => setAwards((now) => ({ ...Object.fromEntries(here.students.map(({ id }) => [id, ALL_TAKE_PART])), ...Object.fromEntries(Object.entries(now).filter(([, award]) => award)) }))}>All of {here.name} took part</Button>
        </div>
        <datalist id="awards">{AWARDS.map((value) => <option key={value} value={value} />)}</datalist>
        <ul className="divide-y rounded-lg border bg-card">
          {here.students.map(({ id, name, no }) => (
            <li key={id} className="grid gap-x-6 gap-y-2 px-4 py-2.5 sm:grid-cols-[1fr_16rem] sm:items-center">
              <span className="min-w-0 break-words"><span className="font-semibold">{name}</span> <span className="text-muted-foreground">{no}</span></span>
              <Input list="awards" aria-label={`Award for ${name}`} placeholder="No certificate" value={awards[id] ?? ''} onChange={(event) => setAwards((now) => ({ ...now, [id]: event.target.value }))} maxLength={MAX_FIELD} autoComplete="off" />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="chosen" className="space-y-4">
        <h2 id="chosen" className="text-xl font-bold">Chosen so far</h2>
        {chosen.length ? <ul className="columns-1 gap-8 sm:columns-2">{chosen.map(({ id, name, place }) => <li key={id} className="break-inside-avoid py-0.5"><span className="font-semibold">{name}</span>, {place}: {awards[id]}</li>)}</ul> : <p className="text-muted-foreground">Write an award beside each student who gets a certificate.</p>}
        <Message message={message} />
        <Button disabled={pending || !chosen.length || chosen.length > 300}>{pending ? 'Making…' : chosen.length === 1 ? 'Make 1 certificate' : `Make ${chosen.length} certificates`}</Button>
        {chosen.length > 300 && <p className="text-wait">Up to 300 certificates can be made at once.</p>}
      </section>
    </form>
  )
}
