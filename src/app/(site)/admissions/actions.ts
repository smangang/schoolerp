'use server'
import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { DOCUMENTS, MAX_DOCUMENT_BYTES, parseAdmission, type AdmissionDocument } from '@/lib/admission-form'
import { detectFileType } from '@/lib/file-type'
import { isExternalRequest } from '@/lib/network'
import { createRateLimit } from '@/lib/rate-limit'
import { getSiteInfo } from '@/lib/site'
import { createServiceClient } from '@/lib/supabase/server'

export type AdmissionResult = { error: string } | { reference: string }

const HOUR = 60 * 60_000
const allowVisitor = createRateLimit(5, HOUR)
const MAX_PER_DAY = 300

export async function submitAdmission(form: FormData): Promise<AdmissionResult> {
  if (!(await getSiteInfo()).admissions_open) return { error: 'Admissions are closed. Contact the school office.' }

  const parsed = parseAdmission(form)
  if ('error' in parsed) return parsed

  const files: { key: string; bytes: Uint8Array; ext: string; mime: string }[] = []
  for (const { key, label } of DOCUMENTS) {
    const file = form.get(key)
    if (!(file instanceof File) || !file.size) continue
    if (file.size > MAX_DOCUMENT_BYTES) return { error: `${label}: the file is larger than 5 MB.` }
    const bytes = new Uint8Array(await file.arrayBuffer())
    const type = detectFileType(bytes)
    if (!type) return { error: `${label}: use a PDF, JPG or PNG file.` }
    files.push({ key, bytes, ...type })
  }

  const service = createServiceClient()
  // Limits what a stranger can store on the school's PC. The office can enter as
  // many as it likes: on the school network every device looks like the same visitor.
  const requestHeaders = await headers()
  if (isExternalRequest(requestHeaders)) {
    if (!allowVisitor(requestHeaders.get('cf-connecting-ip') ?? 'unknown')) {
      return { error: 'Several applications were just sent from this connection. Try again in an hour, or call the school.' }
    }
    const { count, error } = await service
      .from('admissions')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', new Date(Date.now() - 24 * HOUR).toISOString())
    if (error || (count ?? 0) >= MAX_PER_DAY) {
      return { error: 'The school cannot take more online applications today. Try tomorrow, or call the school.' }
    }
  }

  const id = randomUUID()
  const bucket = service.storage.from('admissions')
  const documents: AdmissionDocument[] = []
  const undo = async () => {
    if (documents.length) await bucket.remove(documents.map(({ path }) => path))
  }
  for (const { key, bytes, ext, mime } of files) {
    const path = `${id}/${key}.${ext}`
    const { error } = await bucket.upload(path, bytes, { contentType: mime })
    if (error) {
      console.error('Saving an admission document failed:', error.message)
      await undo()
      return { error: 'The documents could not be saved. Try again in a moment.' }
    }
    documents.push({ key, path, size: bytes.length })
  }

  const { data, error } = await service
    .from('admissions')
    .insert({ id, ...parsed.value, documents_json: documents })
    .select('reference_no')
    .single<{ reference_no: string }>()
  if (error) {
    console.error('Saving an admission failed:', error.message)
    await undo()
    return { error: 'The application could not be saved. Try again in a moment.' }
  }
  return { reference: data.reference_no }
}
