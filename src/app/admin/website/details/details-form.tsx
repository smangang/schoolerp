'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { SiteInfo } from '@/lib/site'
import { saveDetails } from '../actions'
import { PhotoPicker, type Picked } from '../photo-picker'
import { useSave } from '../use-save'

export function DetailsForm({ site }: { site: SiteInfo }) {
  const { error, pending, run } = useSave()
  const [saved, setSaved] = useState(site.principal_photo_path ? [site.principal_photo_path] : [])
  const [picked, setPicked] = useState<Picked[]>([])
  const [logo, setLogo] = useState(site.school_logo_path ? [site.school_logo_path] : [])
  const [newLogo, setNewLogo] = useState<Picked[]>([])

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    for (const path of [...saved, ...logo]) form.append('keep', path)
    newLogo.forEach(({ file }) => form.append('logo', file))
    picked.forEach(({ file }) => form.append('photos', file))
    run(() => saveDetails(form))
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      <p className="text-muted-foreground">Shown on the public website, and at the top of receipts and certificates.</p>
      <Field id="school_name" label="School name"><Input id="school_name" name="school_name" maxLength={200} defaultValue={site.school_name} required /></Field>
      <Field id="contact_address" label="Address" optional><Textarea id="contact_address" name="contact_address" rows={3} maxLength={500} defaultValue={site.contact_address ?? ''} /></Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="contact_phone" label="Office phone" optional><Input id="contact_phone" name="contact_phone" type="tel" maxLength={60} defaultValue={site.contact_phone ?? ''} /></Field>
        <Field id="contact_email" label="Office email" optional><Input id="contact_email" name="contact_email" type="email" maxLength={254} defaultValue={site.contact_email ?? ''} /></Field>
      </div>
      <Field id="affiliation" label="Board and affiliation number" optional hint="Printed on certificates, such as: Affiliated to CBSE, no. 1234567, UDISE 14060100101.">
        <Input id="affiliation" name="affiliation" maxLength={200} defaultValue={site.affiliation ?? ''} aria-describedby="affiliation-hint" />
      </Field>
      <PhotoPicker label="School logo, for receipts, certificates and ID cards" max={1} saved={logo} onSaved={setLogo} picked={newLogo} onPicked={setNewLogo} />
      <Field id="principal_name" label="Principal’s name" optional><Input id="principal_name" name="principal_name" maxLength={200} defaultValue={site.principal_name ?? ''} /></Field>
      <Field id="principal_message" label="Principal’s message" optional hint="The home page leaves this part out while the message is empty.">
        <Textarea id="principal_message" name="principal_message" rows={7} maxLength={5000} defaultValue={site.principal_message ?? ''} aria-describedby="principal_message-hint" />
      </Field>
      <PhotoPicker label="Principal’s photo" max={1} saved={saved} onSaved={setSaved} picked={picked} onPicked={setPicked} />
      <label htmlFor="admissions_open" className="flex items-start gap-3">
        <input id="admissions_open" name="admissions_open" type="checkbox" defaultChecked={site.admissions_open} className="mt-1 size-5 accent-primary" />
        <span>
          <span className="font-semibold">Accept admission applications online</span>
          <span className="block text-muted-foreground">Shows the application form to visitors.</span>
        </span>
      </label>
      {error && <p role="alert" className="border-l-4 border-closed bg-card px-4 py-3 text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
        <Link href="/admin/website" className={buttonVariants({ variant: 'outline' })}>Cancel</Link>
      </div>
    </form>
  )
}
