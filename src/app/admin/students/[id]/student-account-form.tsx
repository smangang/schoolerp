'use client'
import { useState } from 'react'
import { TemporaryPassword } from '@/app/admin/staff/temporary-password'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { addStudentAccount, removeStudentAccount, resetStudentPassword, type StudentAccountResult } from './student-account-actions'

export function StudentAccountForm({ id, name, exists }: { id: string; name: string; exists: boolean }) {
  const { message, pending, run } = useAction()
  const [account, setAccount] = useState<StudentAccountResult['account']>()
  const start = (action: () => Promise<StudentAccountResult>) => {
    setAccount(undefined)
    let made: StudentAccountResult['account']
    run(async () => {
      const result = await action()
      made = result.account
      return result
    }, () => setAccount(made))
  }
  return (
    <div className="mt-1 space-y-3">
      {exists ? (
        <p className="flex flex-wrap gap-x-4">
          <button type="button" disabled={pending} aria-label="New password for the student" className="text-primary underline underline-offset-4" onClick={() => {
            if (window.confirm(`Replace the password for ${name}? The old one stops working at once.`)) start(() => resetStudentPassword(id))
          }}>New password</button>
          <button type="button" disabled={pending} aria-label="Remove the student’s account" className="text-destructive underline underline-offset-4" onClick={() => {
            if (window.confirm(`Delete the account of ${name}? The student’s record stays.`)) start(() => removeStudentAccount(id))
          }}>Remove</button>
        </p>
      ) : <Button type="button" variant="outline" disabled={pending} onClick={() => start(() => addStudentAccount(id))}>{pending ? 'Creating…' : 'Let the student sign in'}</Button>}
      {account && <TemporaryPassword {...account} />}
      <Message message={message} />
    </div>
  )
}
