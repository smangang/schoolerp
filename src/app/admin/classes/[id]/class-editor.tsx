'use client'
import Link from 'next/link'
import { useRef } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useAction } from '@/lib/use-action'
import { addSections, copySubjects, deleteClass, deleteSection, deleteSubject, saveClass, saveSection, saveSubject } from '../actions'
import { ClassFields } from '../class-fields'

export interface Teacher { id: string; name: string; available: boolean }
export interface Section { id: string; section_name: string; class_teacher_id: string | null; capacity: number | null }
export interface Subject { id: string; name: string; code: string; type: 'Theory' | 'Practical'; teacher_id: string | null }
type Named = { id: string; name: string }

export function ClassEditor({ id, name, after, others, sections, subjects, teachers }: {
  id: string
  name: string
  after: string
  others: Named[]
  sections: Section[]
  subjects: Subject[]
  teachers: Teacher[]
}) {
  return (
    <div className="space-y-14">
      {!teachers.some(({ available }) => available) && (
        <p className="border-l-4 border-wait bg-card px-4 py-3">
          There are no teachers to choose yet. <Link href="/admin/staff/new" className="text-primary underline underline-offset-4">Add a teacher</Link>, then come back to assign them.
        </p>
      )}
      <Sections classId={id} sections={sections} teachers={teachers} />
      <Subjects classId={id} subjects={subjects} teachers={teachers} others={others} />
      <ClassDetails id={id} name={name} after={after} others={others} />
    </div>
  )
}

const submit = (save: (form: FormData, element: HTMLFormElement) => void) => (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  save(new FormData(event.currentTarget), event.currentTarget)
}

function TeacherSelect({ label, value, teachers }: { label: string; value: string | null; teachers: Teacher[] }) {
  return (
    <Select name="teacher_id" aria-label={label} defaultValue={value ?? ''}>
      <option value="">Nobody yet</option>
      {teachers.filter((teacher) => teacher.available || teacher.id === value).map((teacher) => (
        <option key={teacher.id} value={teacher.id}>{teacher.name}{!teacher.available && ' (no longer a teacher here)'}</option>
      ))}
    </Select>
  )
}

/** Column names for wide screens. Phones show a label above each box instead. */
function Heads({ columns, names }: { columns: string; names: string[] }) {
  return <div aria-hidden className={`hidden gap-3 px-4 pb-1 text-muted-foreground md:grid ${columns}`}>{names.map((head) => <span key={head}>{head}</span>)}</div>
}
const Small = ({ children }: { children: string }) => <span aria-hidden className="mb-1 block text-base text-muted-foreground md:hidden">{children}</span>

const SECTION_COLUMNS = 'md:grid-cols-[8rem_1fr_6rem_auto]'
const SUBJECT_COLUMNS = 'md:grid-cols-[1.3fr_6rem_8rem_1.3fr_auto]'

function Sections({ classId, sections, teachers }: { classId: string; sections: Section[]; teachers: Teacher[] }) {
  const { message, pending, run } = useAction()
  return (
    <section aria-labelledby="sections">
      <h2 id="sections" className="text-xl font-bold">Sections</h2>
      <p className="mb-4 text-muted-foreground">The class teacher sees every student in the section and marks attendance. Teachers of the class’s subjects can also mark it.</p>
      {sections.length > 0 && (
        <>
          <Heads columns={SECTION_COLUMNS} names={['Section', 'Class teacher', 'Seats']} />
          <ul className="mb-5 divide-y rounded-lg border bg-card">
            {sections.map((section) => (
              // A new key after each save shows the tidied values.
              <li key={JSON.stringify(section)}>
                <form className={`grid grid-cols-2 items-end gap-3 px-4 py-3 ${SECTION_COLUMNS}`} aria-label={`Section ${section.section_name}`} onSubmit={submit((form) => run(() => saveSection(section.id, form)))}>
                  <div><Small>Section</Small><Input name="name" aria-label="Section name" defaultValue={section.section_name} maxLength={30} required /></div>
                  <div className="order-1 col-span-2 md:order-none md:col-span-1"><Small>Class teacher</Small><TeacherSelect label="Class teacher" value={section.class_teacher_id} teachers={teachers} /></div>
                  <div><Small>Seats</Small><Input name="capacity" aria-label="Seats" type="number" min={1} max={999} defaultValue={section.capacity ?? ''} /></div>
                  <RowButtons pending={pending} name={`section ${section.section_name}`} onDelete={() => run(() => deleteSection(section.id))} warning={`Delete section ${section.section_name}? Its timetable and homework are deleted too.`} />
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
      <form className="flex max-w-xl flex-wrap items-end gap-3" onSubmit={submit((form, element) => run(() => addSections(classId, form), () => element.reset()))}>
        <div className="min-w-48 flex-1"><Field id="names" label="Add sections"><Input id="names" name="names" placeholder="A, B, C" maxLength={400} required /></Field></div>
        <Button variant={sections.length ? 'outline' : 'default'} disabled={pending}>Add</Button>
      </form>
      <div className="mt-4"><Message message={message} /></div>
    </section>
  )
}

function Subjects({ classId, subjects, teachers, others }: { classId: string; subjects: Subject[]; teachers: Teacher[]; others: Named[] }) {
  const { message, pending, run } = useAction()
  const nameBox = useRef<HTMLInputElement>(null)
  return (
    <section aria-labelledby="subjects">
      <h2 id="subjects" className="text-xl font-bold">Subjects</h2>
      <p className="mb-4 text-muted-foreground">
        The teacher named here teaches the subject to every section. If sections have different teachers, choose “Nobody yet” and set them in the timetable when it is ready.
      </p>
      {subjects.length > 0 && (
        <>
          <Heads columns={SUBJECT_COLUMNS} names={['Subject', 'Code', 'Type', 'Teacher']} />
          <ul className="mb-8 divide-y rounded-lg border bg-card">
            {subjects.map((subject) => (
              <li key={JSON.stringify(subject)}>
                <form className={`grid grid-cols-2 items-end gap-3 px-4 py-3 ${SUBJECT_COLUMNS}`} aria-label={`${subject.name} ${subject.type}`} onSubmit={submit((form) => run(() => saveSubject(classId, subject.id, form)))}>
                  <div className="col-span-2 md:col-span-1"><Small>Subject</Small><Input name="name" aria-label="Subject name" defaultValue={subject.name} maxLength={100} required /></div>
                  <div><Small>Code</Small><Input name="code" aria-label="Code" defaultValue={subject.code} maxLength={20} required /></div>
                  <div><Small>Type</Small><TypeSelect value={subject.type} /></div>
                  <div className="col-span-2 md:col-span-1"><Small>Teacher</Small><TeacherSelect label="Teacher" value={subject.teacher_id} teachers={teachers} /></div>
                  <RowButtons pending={pending} name={subject.name} onDelete={() => run(() => deleteSubject(subject.id))} warning={`Delete ${subject.name} (${subject.type}) from this class?`} />
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
      <Message message={message} />
      <div className="mt-4 grid gap-x-14 gap-y-8 md:grid-cols-[1fr_18rem]">
        <form className="space-y-4" onSubmit={submit((form, element) => run(() => saveSubject(classId, null, form), () => { element.reset(); nameBox.current?.focus() }))}>
          <h3 className="text-lg font-bold">Add a subject</h3>
          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <Field id="subject-name" label="Subject"><Input id="subject-name" ref={nameBox} name="name" maxLength={100} required /></Field>
            <Field id="subject-type" label="Type"><TypeSelect id="subject-type" value="Theory" /></Field>
            <div className="space-y-1.5"><span className="block font-semibold">Teacher</span><TeacherSelect label="Teacher" value={null} teachers={teachers} /></div>
            <Field id="subject-code" label="Code" optional><Input id="subject-code" name="code" maxLength={20} placeholder="MAT" /></Field>
          </div>
          <Button disabled={pending}>Add subject</Button>
        </form>
        {others.length > 0 && (
          <form className="space-y-4" onSubmit={submit((form) => run(() => copySubjects(classId, form)))}>
            <h3 className="text-lg font-bold">Copy from another class</h3>
            <Field id="from" label="Class" hint="Copies the subjects without their teachers.">
              <Select id="from" name="from" defaultValue="" aria-describedby="from-hint" required>
                <option value="" disabled>Choose</option>
                {others.map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
              </Select>
            </Field>
            <Button variant="outline" disabled={pending}>Copy subjects</Button>
          </form>
        )}
      </div>
    </section>
  )
}

function TypeSelect({ id, value }: { id?: string; value: Subject['type'] }) {
  return <Select id={id} name="type" aria-label={id ? undefined : 'Type'} defaultValue={value}><option>Theory</option><option>Practical</option></Select>
}

function RowButtons({ pending, name, onDelete, warning }: { pending: boolean; name: string; onDelete: () => void; warning: string }) {
  return (
    <div className="order-2 col-span-2 flex gap-2 md:order-none md:col-span-1">
      <Button size="sm" variant="outline" className="md:h-11" disabled={pending} aria-label={`Save ${name}`}>Save</Button>
      <Button size="sm" variant="outline" className="text-destructive md:h-11" type="button" disabled={pending} aria-label={`Delete ${name}`} onClick={() => { if (window.confirm(warning)) onDelete() }}>Delete</Button>
    </div>
  )
}

function ClassDetails({ id, name, after, others }: { id: string; name: string; after: string; others: Named[] }) {
  const { message, pending, run } = useAction()
  return (
    <section aria-labelledby="details" className="max-w-md">
      <h2 id="details" className="mb-4 text-xl font-bold">Name and place</h2>
      <form key={`${name} ${after}`} className="space-y-4" onSubmit={submit((form) => run(() => saveClass(id, form)))}>
        <ClassFields name={name} after={after} others={others} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>Save class</Button>
          <Button type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => { if (window.confirm(`Delete ${name}?`)) run(() => deleteClass(id)) }}>Delete class</Button>
        </div>
      </form>
      <div className="mt-4"><Message message={message} /></div>
    </section>
  )
}
