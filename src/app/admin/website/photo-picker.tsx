'use client'
import { X } from 'lucide-react'
import { useState } from 'react'
import { Photo } from '@/components/photo'
import { shrinkImage } from '@/lib/shrink-image'

export interface Picked {
  file: File
  preview: string
}

/** Photos already saved, plus new ones waiting for the form to be saved. */
export function PhotoPicker({ label, max, saved, onSaved, picked, onPicked }: {
  label: string
  max: number
  saved: string[]
  onSaved: (paths: string[]) => void
  picked: Picked[]
  onPicked: (update: (photos: Picked[]) => Picked[]) => void
}) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const room = max - saved.length - picked.length

  async function add(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    setError(null)
    if (files.length > room) return setError(`There is room for ${room} more.`)
    setWorking(true)
    // One at a time: decoding twenty phone photos at once can crash a phone's browser.
    for (const file of files) {
      const smaller = await shrinkImage(file, 1600)
      if (smaller === file) setError(`${file.name} could not be read. Use a JPG, PNG or WebP photo.`)
      else onPicked((photos) => [...photos, { file: smaller, preview: URL.createObjectURL(smaller) }])
    }
    setWorking(false)
  }

  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">{label}</legend>
      {saved.length + picked.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {saved.map((path, i) => (
            <Tile key={path} name={`saved photo ${i + 1}`} onRemove={() => onSaved(saved.filter((other) => other !== path))}>
              <Photo path={path} alt="" className="aspect-square w-full object-cover" />
            </Tile>
          ))}
          {picked.map((photo, i) => (
            <Tile key={photo.preview} name={`new photo ${i + 1}`} onRemove={() => {
              URL.revokeObjectURL(photo.preview)
              onPicked((photos) => photos.filter((other) => other !== photo))
            }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.preview} alt="" className="aspect-square w-full object-cover" />
            </Tile>
          ))}
        </ul>
      )}
      {room > 0 && (
        <input type="file" aria-label={label} accept="image/jpeg,image/png,image/webp" multiple={max > 1} disabled={working} onChange={add} className="block w-full rounded-md border border-input bg-card p-2 file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-muted file:px-3 file:font-semibold" />
      )}
      <p role="status" className="text-base text-muted-foreground">{working && 'Preparing photos…'}</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </fieldset>
  )
}

function Tile({ name, onRemove, children }: { name: string; onRemove: () => void; children: React.ReactNode }) {
  return (
    <li className="relative">
      {children}
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-foreground text-background outline-none focus-visible:ring-3 focus-visible:ring-signal [&_svg]:size-4"><X aria-hidden /></button>
    </li>
  )
}
