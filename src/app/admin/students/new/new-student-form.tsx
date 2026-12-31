'use client'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import type { ClassOption, StudentInput } from '@/lib/students'
import { useAction } from '@/lib/use-action'
import { addStudent } from '../actions'
import { StudentFields } from '../student-fields'

export function NewStudentForm({ admissionId, ...fields }: {
  admissionId: string | null
  student: Partial<StudentInput>
  classes: ClassOption[]
  latestBirthDate: string
}) {
  const { message, pending, run } = useAction()
  return (
    <form className="max-w-2xl space-y-5" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      run(() => addStudent(admissionId, form))
    }}>
      <StudentFields {...fields} />
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Adding…' : 'Add student'}</Button>
    </form>
  )
}
