'use client'
import { useRef, useState, useTransition } from 'react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DOCUMENTS, GENDERS, MAX_DOCUMENT_BYTES } from '@/lib/admission-form'
import { shrinkImage } from '@/lib/shrink-image'
import { cn } from '@/lib/utils'
import { submitAdmission } from './actions'

const STEPS = ['Child', 'Parent or guardian', 'Documents'] as const

export function AdmissionForm({ classes, phone, latestBirthDate }: {
  classes: { id: string; name: string }[]
  phone: string | null
  latestBirthDate: string
}) {
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [reference, setReference] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  function go(to: number) {
    setError(null)
    setStep(to)
    // After the new step is on the page, so screen readers and phones start at its top.
    setTimeout(() => heading.current?.focus())
  }

  function next(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step < STEPS.length - 1) return go(step + 1)
    const data = new FormData(form.current!)
    setError(null)
    startTransition(async () => {
      try {
        for (const { key, label } of DOCUMENTS) {
          const file = data.get(key)
          if (!(file instanceof File) || !file.size) {
            data.delete(key)
            continue
          }
          const smaller = await shrinkImage(file, 2200)
          if (smaller.size > MAX_DOCUMENT_BYTES) return setError(`${label}: the file is larger than 5 MB.`)
          data.set(key, smaller)
        }
        const result = await submitAdmission(data)
        if ('error' in result) setError(result.error)
        else setReference(result.reference)
      } catch {
        setError('The school server did not answer. Your answers are still here. Check your connection and try again.')
      }
    })
  }

  if (reference) {
    return (
      <div role="status" className="mt-8 rounded-2xl bg-primary p-2 text-primary-foreground">
        <div className="rounded-xl border-2 border-primary-foreground px-6 py-8">
          <p className="text-2xl font-bold">Application received</p>
          <p className="mt-4">Your reference number</p>
          <p className="text-5xl font-extrabold [font-stretch:120%]">{reference}</p>
          <p className="mt-4">Write this number down. The school office will call you{phone ? `. To ask about your application, call ${phone}.` : ' about the next step.'}</p>
        </div>
      </div>
    )
  }

  return (
    <form ref={form} onSubmit={next} className="mt-6">
      <ol className="mb-8 grid grid-cols-3 gap-2">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === step ? 'step' : undefined} className={cn('border-t-4 pt-2 leading-tight', i <= step ? 'border-primary font-semibold' : 'border-border text-muted-foreground')}>
            {i + 1}. {name}
          </li>
        ))}
      </ol>
      <h2 ref={heading} tabIndex={-1} className="mb-5 text-2xl font-bold outline-none">{STEPS[step]}</h2>

      {/* Every step stays on the page so nothing typed is lost. Only the visible one has required fields. */}
      <Step shown={step === 0}>
        <Field id="applicant_name" label="Child’s full name"><Input id="applicant_name" name="applicant_name" maxLength={200} required={step === 0} /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="dob" label="Date of birth"><Input id="dob" name="dob" type="date" min="1980-01-01" max={latestBirthDate} required={step === 0} /></Field>
          <Field id="gender" label="Gender">
            <Select id="gender" name="gender" defaultValue="" required={step === 0}>
              <option value="" disabled>Choose</option>
              {GENDERS.map((gender) => <option key={gender}>{gender}</option>)}
            </Select>
          </Field>
        </div>
        <Field id="applying_class_id" label="Applying for">
          <Select id="applying_class_id" name="applying_class_id" defaultValue="" required={step === 0}>
            <option value="" disabled>Choose a class</option>
            {classes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </Select>
        </Field>
        <Field id="previous_school" label="Previous school" optional><Input id="previous_school" name="previous_school" maxLength={200} /></Field>
      </Step>

      <Step shown={step === 1}>
        <Field id="parent_name" label="Your full name"><Input id="parent_name" name="parent_name" autoComplete="name" maxLength={200} required={step === 1} /></Field>
        <Field id="phone" label="Phone" hint="The school will call this number.">
          <Input id="phone" name="phone" type="tel" autoComplete="tel" pattern="[0-9+\(\) \-]{6,20}" title="Digits only, such as 98765 43210" aria-describedby="phone-hint" required={step === 1} />
        </Field>
        <Field id="email" label="Email" optional><Input id="email" name="email" type="email" autoComplete="email" maxLength={254} /></Field>
        <Field id="address" label="Home address"><Textarea id="address" name="address" rows={3} autoComplete="street-address" maxLength={500} required={step === 1} /></Field>
      </Step>

      <Step shown={step === 2}>
        <p className="text-muted-foreground">Add what you have as a PDF or a photo. You can send the application without documents and bring them to the school later.</p>
        {DOCUMENTS.map(({ key, label }) => (
          <Field key={key} id={key} label={label} optional>
            <input id={key} name={key} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="block w-full rounded-md border border-input bg-card p-2 file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-muted file:px-3 file:font-semibold" />
          </Field>
        ))}
      </Step>

      {error && <p role="alert" className="mt-5 border-l-4 border-closed bg-card px-4 py-3 text-destructive">{error}</p>}
      <div className="mt-8 flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Sending…' : step < STEPS.length - 1 ? 'Continue' : 'Send application'}</Button>
        {step > 0 && <Button type="button" variant="outline" disabled={pending} onClick={() => go(step - 1)}>Back</Button>}
      </div>
    </form>
  )
}

function Step({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  return <div hidden={!shown} className="space-y-5">{children}</div>
}
