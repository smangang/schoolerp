'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CERTIFICATE_FIELDS, MAX_FIELD, type CertificateType } from '@/lib/certificates'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { issueCertificate } from '../../certificates/actions'

export function CertificateForm({ student, name, type, known }: { student: string; name: string; type: CertificateType; known: Record<string, string> }) {
  const { message, pending, run } = useAction()
  const [certificate, setCertificate] = useState<string | null>(null)
  const transfer = type === 'TC'
  return (
    <form className="max-w-2xl space-y-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      if (transfer && !window.confirm(`Make the transfer certificate? ${name} will be marked as having left the school.`)) return
      // Kept for a retry after a lost answer, so only one certificate is made.
      const id = certificate ?? randomId()
      setCertificate(id)
      run(() => issueCertificate(id, student, type, data))
    }}>
      {transfer && <p className="text-muted-foreground">Anything left empty prints as a blank line to fill in by hand.</p>}
      <div className={transfer ? 'grid items-end gap-5 sm:grid-cols-2' : 'space-y-5'}>
        {CERTIFICATE_FIELDS[type].map(({ key, label, kind, required, suggestions }) => (
          <Field key={key} id={key} label={label} optional={!required}>
            <Input id={key} name={key} type={kind ?? 'text'} defaultValue={known[key]} required={required} maxLength={kind ? undefined : MAX_FIELD} list={suggestions && `${key}-list`} autoComplete="off" />
            {suggestions && <datalist id={`${key}-list`}>{suggestions.map((value) => <option key={value} value={value} />)}</datalist>}
          </Field>
        ))}
      </div>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Making…' : 'Make certificate'}</Button>
    </form>
  )
}
