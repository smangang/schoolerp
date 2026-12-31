'use client'
import { useState, useTransition } from 'react'
import { TemporaryPassword } from '@/app/admin/staff/temporary-password'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { RELATIONSHIPS, type Relationship } from '@/lib/sign-in'
import { addParent, removeParent, resetParentPassword, type ParentResult } from './parent-actions'

export interface ParentAccount { id: string; name: string; mobile: string; relationship: Relationship; others: string[]; used: string }

export function ParentForms({ student, suggested, parents }: {
  student: { id: string; name: string }
  suggested: { name: string | null; mobile: string | null } | null
  parents: ParentAccount[]
}) {
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [account, setAccount] = useState<ParentResult['account']>()
  const [adding, setAdding] = useState(false)
  const [pending, startTransition] = useTransition()

  const run = (action: () => Promise<ParentResult>) => {
    setMessage(null)
    setAccount(undefined)
    startTransition(async () => {
      const result = await action().catch((): ParentResult => ({ error: 'The school server did not answer. Check whether the change was saved, then try again.' }))
      // In a transition, so the message appears together with the refreshed page, not before it.
      startTransition(() => {
        if (result.error) return setMessage({ text: result.error, failed: true })
        if (result.existing) return
        setAccount(result.account)
        setAdding(false)
        if (result.done) setMessage({ text: result.done, failed: false })
      })
    })
  }
  const add = async (form: FormData): Promise<ParentResult> => {
    const result = await addParent(student.id, null, form)
    if (!result.existing) return result
    const { id, name, children } = result.existing
    if (parents.some((parent) => parent.id === id)) return { error: `${name} is already on the list.` }
    const has = children.length ? `, parent of ${children.join(' and ')}` : ''
    return window.confirm(`This number already belongs to ${name}${has}. Let them see ${student.name} too?`) ? addParent(student.id, id, form) : result
  }

  return (
    <div className="mt-1 space-y-3">
      {parents.length > 0 ? (
        <ul>
          {parents.map((parent) => (
            <li key={parent.id} className="border-t py-2 first:border-t-0">
              <p className="font-semibold break-words">{parent.name}</p>
              <p>{parent.relationship}, {parent.mobile}</p>
              {parent.others.length > 0 && <p>Also sees {parent.others.join(' and ')}</p>}
              <p className="text-muted-foreground">{parent.used}</p>
              <p className="flex flex-wrap gap-x-4">
                <button type="button" disabled={pending} aria-label={`New password for ${parent.name}`} className="text-primary underline underline-offset-4" onClick={() => {
                  if (window.confirm(`Replace the password for ${parent.name}? The old one stops working at once.`)) run(() => resetParentPassword({ id: parent.id, name: parent.name, mobile: parent.mobile }))
                }}>New password</button>
                <button type="button" disabled={pending} aria-label={`Remove ${parent.name}`} className="text-destructive underline underline-offset-4" onClick={() => {
                  if (window.confirm(`Stop ${parent.name} from seeing ${student.name}?${parent.others.length ? '' : ' Their account is deleted.'}`)) run(() => removeParent(student.id, parent.id))
                }}>Remove</button>
              </p>
            </li>
          ))}
        </ul>
      ) : <p>No parent can sign in yet.</p>}
      {account && <TemporaryPassword {...account} />}
      <Message message={message} />
      {adding ? (
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          run(() => add(form))
        }}>
          <Field id="parent_name" label="Parent’s name"><Input id="parent_name" name="full_name" defaultValue={suggested?.name ?? ''} maxLength={200} required /></Field>
          <Field id="parent_mobile" label="Mobile number" hint="They sign in with this number."><Input id="parent_mobile" name="mobile" type="tel" defaultValue={suggested?.mobile ?? ''} aria-describedby="parent_mobile-hint" required /></Field>
          <Field id="relationship" label="Relationship">
            <Select id="relationship" name="relationship" defaultValue="" required>
              <option value="" disabled>Choose</option>
              {RELATIONSHIPS.map((value) => <option key={value}>{value}</option>)}
            </Select>
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button disabled={pending}>{pending ? 'Saving…' : 'Create account'}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => { setAdding(false); setMessage(null) }}>Cancel</Button>
          </div>
        </form>
      ) : <Button type="button" variant="outline" disabled={pending} onClick={() => { setAdding(true); setAccount(undefined); setMessage(null) }}>Add a parent</Button>}
    </div>
  )
}
