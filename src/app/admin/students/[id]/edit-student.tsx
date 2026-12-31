'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { shrinkImage } from '@/lib/shrink-image'
import { STUDENT_STATUS_LABEL, STUDENT_STATUSES, type ClassOption } from '@/lib/students'
import { useAction } from '@/lib/use-action'
import { deleteStudent, savePhoto, updateStudent } from '../actions'
import { StudentFields } from '../student-fields'
import type { StudentRecord } from './page'

export function EditStudent({ student, classes, latestBirthDate, canDelete, children }: {
  student: StudentRecord
  classes: ClassOption[]
  latestBirthDate: string
  canDelete: boolean
  children: React.ReactNode
}) {
  const { message, pending, run } = useAction()
  return (
    <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_16rem]">
      <form className="space-y-5" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        run(() => updateStudent(student.id, form))
      }}>
        <StudentFields student={student} classes={classes} latestBirthDate={latestBirthDate} />
        <Field id="status" label="Status">
          <Select id="status" name="status" defaultValue={student.status}>
            {STUDENT_STATUSES.map((value) => <option key={value} value={value}>{STUDENT_STATUS_LABEL[value]}</option>)}
          </Select>
        </Field>
        <Message message={message} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</Button>
          {canDelete && (
            <Button type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => {
              if (window.confirm(`Delete the record of ${student.full_name}? This is for records added by mistake and cannot be undone.`)) run(() => deleteStudent(student.id))
            }}>Delete record</Button>
          )}
        </div>
      </form>
      <aside className="order-first space-y-4 md:order-none">
        <PhotoForm student={student} />
        {student.admission_id && <p><Link href={`/admin/admissions/${student.admission_id}`} className="text-primary underline underline-offset-4">Open the application</Link></p>}
        {children}
      </aside>
    </div>
  )
}

function PhotoForm({ student }: { student: StudentRecord }) {
  const { message, pending, run } = useAction()
  const [failedPath, setFailedPath] = useState<string | null>(null)

  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) run(async () => {
      const form = new FormData()
      form.set('photo', await shrinkImage(file, 800))
      return savePhoto(student.id, form)
    })
  }

  return (
    <div className="space-y-3">
      {student.photo_path && student.photo_path !== failedPath ? (
        // The path changes with every new photo, so the browser never shows an old one.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/admin/students/${student.id}/photo?v=${encodeURIComponent(student.photo_path)}`} alt={student.full_name} onError={() => setFailedPath(student.photo_path)} className="aspect-[4/5] w-40 rounded-lg object-cover md:w-full" />
      ) : (
        <p className="grid aspect-[4/5] w-40 place-items-center rounded-lg border border-dashed border-input text-muted-foreground md:w-full">No photo yet</p>
      )}
      <Field id="photo" label={student.photo_path ? 'Replace the photo' : 'Add a photo'}>
        <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={choose} className="block w-full rounded-md border border-input bg-card p-2 file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-muted file:px-3 file:font-semibold" />
      </Field>
      <Message message={message} />
    </div>
  )
}
