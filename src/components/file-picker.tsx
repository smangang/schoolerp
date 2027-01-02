'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { checkFiles, fileLabels, MAX_FILES } from '@/lib/homework'
import { shrinkImage } from '@/lib/shrink-image'

/** Wide enough to read a photographed page. */
const PHOTO_SIDE = 2000

/** Narrower rules than the usual ones: the types, in words too, and the size of each file. */
export interface FileRules { mimes: string[]; types: string; bytes: number }

/** The files of one record: those already saved, and those chosen now. `field` is for a form with several lists. */
export function useFiles(saved: string[] = [], rules?: FileRules, field = 'files') {
  const [kept, setKept] = useState(() => fileLabels(saved))
  const [files, setFiles] = useState<File[]>([])
  const other = rules && files.find(({ type }) => !rules.mimes.includes(type))
  // Photos are made smaller before they are sent, so only the size of the others is known already.
  const large = checkFiles(files.filter(({ type }) => !type.startsWith('image/')), 0, rules?.bytes)
  return {
    kept, setKept, files, setFiles, mimes: rules?.mimes,
    problem: checkFiles([], kept.length + files.length) ?? (other ? `${other.name} is not a ${rules.types} file.` : large),
    /** Adds the files to a form under `field`, and the names of those to keep. Returns what is wrong with them, or null. */
    async addTo(data: FormData): Promise<string | null> {
      data.delete('picker')
      if (other || large) return other ? `${other.name} is not a ${rules!.types} file.` : large
      const small = await Promise.all(files.map((file) => shrinkImage(file, PHOTO_SIDE, rules?.bytes)))
      const wrong = checkFiles(small, kept.length, rules?.bytes)
      if (wrong) return wrong
      for (const file of small) data.append(field, file)
      for (const { name } of kept) data.append('keep', name)
      return null
    },
  }
}

export function FilePicker({ id = 'picker', list, label, hint, folder, pending, required = false }: {
  /** Needed when one page has several. */
  id?: string
  list: ReturnType<typeof useFiles>
  label: string
  hint: string
  /** Where the saved files are served, without a slash at the end. */
  folder: string
  pending: boolean
  required?: boolean
}) {
  const { kept, setKept, files, setFiles, problem, mimes } = list
  return (
    <>
      <Field id={id} label={label} optional={!required} hint={`Up to ${MAX_FILES} files. ${hint}`}>
        <Input id={id} name="picker" type="file" accept={mimes?.join() ?? 'image/*,application/pdf'} multiple aria-describedby={`${id}-hint`} className="h-auto py-2 file:mr-3 file:font-semibold" onChange={(event) => {
          setFiles([...files, ...(event.target.files ?? [])])
          event.target.value = ''
        }} />
      </Field>
      {kept.length + files.length > 0 && (
        <ul aria-label={`Attached files: ${label}`} className="divide-y rounded-md border">
          {kept.map(({ name, label }) => (
            <li key={name} className="flex items-center justify-between gap-4 px-3 py-2">
              <a href={`${folder}/${name}`} target="_blank" className="text-primary underline underline-offset-4">{label}</a>
              <button type="button" disabled={pending} aria-label={`Remove ${label}`} className="text-destructive underline underline-offset-4" onClick={() => setKept(kept.filter((file) => file.name !== name))}>Remove</button>
            </li>
          ))}
          {files.map((file, i) => (
            <li key={i} className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="min-w-0 break-all">{file.name}</span>
              <button type="button" disabled={pending} aria-label={`Remove ${file.name}`} className="text-destructive underline underline-offset-4" onClick={() => setFiles(files.filter((_, at) => at !== i))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="text-destructive">{problem}</p>}
    </>
  )
}
