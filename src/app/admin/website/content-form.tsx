'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { MAX_PHOTOS, type CmsItem, type CmsType } from '@/lib/cms'
import { deleteContent, saveContent } from './actions'
import { PhotoPicker, type Picked } from './photo-picker'
import { useSave } from './use-save'

export function ContentForm({ type, item }: { type: CmsType; item?: CmsItem }) {
  const { error, pending, run } = useSave()
  const [saved, setSaved] = useState(item?.media_paths ?? [])
  const [picked, setPicked] = useState<Picked[]>([])

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    form.set('type', type)
    if (item) form.set('id', item.id)
    saved.forEach((path) => form.append('keep', path))
    picked.forEach(({ file }) => form.append('photos', file))
    run(() => saveContent(form))
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      <Field id="title" label={type === 'Gallery' ? 'Album name' : type === 'Banner' ? 'Caption' : 'Title'}>
        <Input id="title" name="title" maxLength={200} defaultValue={item?.title} required />
      </Field>
      {type === 'Event' && (
        <Field id="event_date" label="Date of the event">
          <Input id="event_date" name="event_date" type="date" defaultValue={item?.event_date ?? ''} required className="sm:w-56" />
        </Field>
      )}
      <Field id="body" label={type === 'Banner' ? 'Second line' : type === 'Gallery' ? 'Description' : 'Text'} optional>
        <Textarea id="body" name="body" rows={type === 'Banner' ? 2 : type === 'Gallery' ? 3 : 8} maxLength={20000} defaultValue={item?.body ?? ''} />
      </Field>
      <PhotoPicker label={type === 'Banner' ? 'Photo' : 'Photos'} max={type === 'Banner' ? 1 : MAX_PHOTOS} saved={saved} onSaved={setSaved} picked={picked} onPicked={setPicked} />
      <label htmlFor="is_public" className="flex items-start gap-3">
        <input id="is_public" name="is_public" type="checkbox" defaultChecked={item?.is_public ?? true} className="mt-1 size-5 accent-primary" />
        <span>
          <span className="font-semibold">Show on the website</span>
          <span className="block text-muted-foreground">Leave this off to keep it as a draft.</span>
        </span>
      </label>
      {error && <p role="alert" className="border-l-4 border-closed bg-card px-4 py-3 text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
        <Link href="/admin/website" className={buttonVariants({ variant: 'outline' })}>Cancel</Link>
        {item && (
          <Button type="button" variant="destructive" disabled={pending} className="sm:ml-auto" onClick={() => {
            if (window.confirm(`Delete “${item.title}” and its photos? This cannot be undone.`)) run(() => deleteContent(item.id))
          }}>Delete</Button>
        )}
      </div>
    </form>
  )
}
