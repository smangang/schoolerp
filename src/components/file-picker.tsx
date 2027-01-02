'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { checkFiles, fileLabels, MAX_FILES } from '@/lib/homework'
import { shrinkImage } from '@/lib/shrink-image'

/** Wide enough to read a photographed page. */
const PHOTO_SIDE = 2000

/** The files of one record: those already saved, and those chosen now. */
export function useFiles(saved: string[] = []) {
  const [kept, setKept] = useState(() => fileLabels(saved))
  const [files, setFiles] = useState<File[]>([])
  return {
    kept, setKept, files, setFiles,
    problem: checkFiles([], kept.length + files.length),
    /** Adds the files to a form as `files` and `keep`. Returns what is wrong with them, or null. */
    async addTo(data: FormData): Promise<string | null> {
      data.delete('picker')
      const small = await Promise.all(files.map((file) => shrinkImage(file, PHOTO_SIDE)))
      const wrong = checkFiles(small, kept.length)
      if (wrong) return wrong
      for (const file of small) data.append('files', file)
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
  const { kept, setKept, files, setFiles, problem } = list
  return (
    <>
      <Field id={id} label={label} optional={!required} hint={`Up to ${MAX_FILES} files. ${hint}`}>
        <Input id={id} name="picker" type="file" accept="image/*,application/pdf" multiple aria-describedby={`${id}-hint`} className="h-auto py-2 file:mr-3 file:font-semibold" onChange={(event) => {
          setFiles([...files, ...(event.target.files ?? [])])
          event.target.value = ''
        }} />
      </Field>
      {kept.length + files.length > 0 && (
        <ul aria-label="Attached files" className="divide-y rounded-md border">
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
