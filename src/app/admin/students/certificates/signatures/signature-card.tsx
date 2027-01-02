'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { inkOnly, signTitle } from '@/lib/certificate-signatures'
import { useAction } from '@/lib/use-action'
import { removeSignature, saveSignature } from './actions'

const READ = 1600, KEEP = 900

/** The ink of a photographed or scanned signature as a picture without the paper, or null when none is found. */
async function cutOut(file: File): Promise<{ file: File; src: string } | null> {
  const bitmap = await createImageBitmap(file), scale = Math.min(1, READ / Math.max(bitmap.width, bitmap.height))
  const sheet = document.createElement('canvas')
  sheet.width = Math.max(1, Math.round(bitmap.width * scale))
  sheet.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = sheet.getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0, sheet.width, sheet.height)
  bitmap.close()
  const cut = inkOnly(context.getImageData(0, 0, sheet.width, sheet.height))
  if (!cut) return null
  context.putImageData(new ImageData(cut.data, sheet.width, sheet.height), 0, 0)
  const { x, y, width, height } = cut.box, smaller = Math.min(1, KEEP / width), result = document.createElement('canvas')
  result.width = Math.max(1, Math.round(width * smaller))
  result.height = Math.max(1, Math.round(height * smaller))
  result.getContext('2d')!.drawImage(sheet, x, y, width, height, 0, 0, result.width, result.height)
  const blob = await new Promise<Blob | null>((resolve) => result.toBlob(resolve, 'image/png'))
  return blob && { file: new File([blob], 'signature.png', { type: 'image/png' }), src: result.toDataURL('image/png') }
}

export function SignatureCard({ title, saved, suggested, editable }: { title: string; saved: { src: string; name: string | null } | null; suggested: string; editable: boolean }) {
  const { message, pending, run } = useAction()
  const [editing, setEditing] = useState(false), [name, setName] = useState(saved?.name ?? suggested)
  const [chosen, setChosen] = useState<{ file: File; src: string } | null>(null), [problem, setProblem] = useState('')
  const label = signTitle(title), id = `sign-${title.replace(/[^a-z0-9]+/g, '-')}`, shown = chosen?.src ?? saved?.src, seal = title.endsWith('seal')

  const pick = async (file: File | undefined) => {
    setProblem('')
    setChosen(null)
    if (!file) return
    const cut = await cutOut(file).catch(() => null)
    if (cut) setChosen(cut)
    else setProblem('No signature was found in this picture. Use dark ink on white paper, and fill most of the photo with the signature.')
  }
  const close = () => { setEditing(false); setChosen(null); setProblem('') }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h3 className="font-semibold">{label}</h3><p className="break-words text-muted-foreground">{saved ? (saved.name ?? 'Picture added') : 'No picture yet'}</p></div>
        {/* White like the certificate, also in dark mode. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown && <span className="grid h-20 w-52 place-items-center rounded-md border bg-white p-2"><img src={shown} alt={`Signature: ${label}`} className="max-h-15 max-w-full" /></span>}
      </div>
      {editable && !editing && (
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => { setName(saved?.name ?? suggested); setEditing(true) }} aria-label={`${saved ? 'Change' : 'Add'}: ${label}`}>{saved ? 'Change' : 'Add'}</Button>
          {saved && <Button type="button" variant="ghost" size="sm" disabled={pending} aria-label={`Remove: ${label}`} onClick={() => { if (window.confirm(`Remove the signature for ${label}? New certificates are then signed by hand.`)) run(() => removeSignature(title)) }}>Remove</Button>}
        </div>
      )}
      {editing && (
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData()
          form.set('name', name)
          if (chosen) form.append('files', chosen.file)
          run(() => saveSignature(title, form), close)
        }}>
          <Field id={`${id}-file`} label={saved ? 'New picture' : 'Picture'} optional={Boolean(saved)}>
            <input id={`${id}-file`} type="file" accept="image/*" onChange={(event) => void pick(event.target.files?.[0])} className="block w-full rounded-md border border-input bg-card p-2 file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-muted file:px-3 file:font-semibold" />
          </Field>
          {problem && <p role="alert" className="text-destructive">{problem}</p>}
          <Field id={`${id}-name`} label="Name under the signature" optional={seal}><Input id={`${id}-name`} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} autoComplete="off" required={!seal} /></Field>
          <div className="flex flex-wrap gap-3">
            <Button size="sm" disabled={pending || (!saved && !chosen)}>{pending ? 'Saving…' : 'Save signature'}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={close}>Cancel</Button>
          </div>
        </form>
      )}
      <Message message={message} />
    </div>
  )
}
