import { isUuid, type AdmissionDocument } from '@/lib/admission-form'
import { mimeForPath } from '@/lib/file-type'
import { createClient } from '@/lib/supabase/server'

/** Streams one private document. Row-level security limits both the row and the file to the office. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; index: string }> }) {
  const { id, index } = await params
  const missing = () => new Response('Not found', { status: 404 })
  if (!isUuid(id) || !/^\d$/.test(index)) return missing()
  const supabase = await createClient()
  const { data } = await supabase.from('admissions').select('documents_json').eq('id', id).maybeSingle()
  const document = (data?.documents_json as AdmissionDocument[] | undefined)?.[Number(index)]
  const mime = document && mimeForPath(document.path)
  if (!document || !mime) return missing()
  const { data: file, error } = await supabase.storage.from('admissions').download(document.path)
  if (error) return missing()
  return new Response(file, {
    headers: { 'content-type': mime, 'content-disposition': 'inline', 'cache-control': 'private, no-store' },
  })
}
