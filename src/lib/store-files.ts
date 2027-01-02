import 'server-only'
import { randomUUID } from 'node:crypto'
import { detectFileType, type FileType } from './file-type'
import type { createClient } from './supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

export const chosenFiles = (form: FormData, field = 'files') => form.getAll(field).filter((file): file is File => file instanceof File && file.size > 0)

export async function removeFiles(supabase: Client, bucket: string, paths: string[]) {
  if (!paths.length) return
  const { error } = await supabase.storage.from(bucket).remove(paths)
  if (error) console.error(`Removing files from ${bucket} failed:`, error.message)
}

/** Stores photos and PDFs in the folder of one record: all of them or none. `prefix` starts each name, and `types` leaves some out. */
export async function storeFiles(supabase: Client, bucket: string, id: string, files: File[], { prefix = '', types }: { prefix?: string; types?: FileType['ext'][] } = {}): Promise<{ paths: string[] } | { error: string }> {
  const ready: { path: string; bytes: Uint8Array; mime: string }[] = []
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const type = detectFileType(bytes)
    if (type && types && !types.includes(type.ext)) return { error: `${file.name} is of another type. Only ${types.map((one) => one.toUpperCase()).join(', ')} are taken.` }
    if (!type) return { error: `${file.name} is not a photo or a PDF. Save it as a PDF first.` }
    ready.push({ path: `${id}/${prefix}${randomUUID()}.${type.ext}`, bytes, mime: type.mime })
  }
  const stored: string[] = []
  for (const { path, bytes, mime } of ready) {
    const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType: mime })
    if (error) {
      console.error(`Saving a file in ${bucket} failed:`, error.message)
      await removeFiles(supabase, bucket, stored)
      return { error: 'The files could not be saved. Try again in a moment.' }
    }
    stored.push(path)
  }
  return { paths: stored }
}
