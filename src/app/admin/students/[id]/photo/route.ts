import { isUuid } from '@/lib/admission-form'
import { mimeForPath } from '@/lib/file-type'
import { createClient } from '@/lib/supabase/server'

/** A private photo. Row-level security decides who may see the student and the file. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const missing = () => new Response('Not found', { status: 404 })
  if (!isUuid(id)) return missing()
  const supabase = await createClient()
  const { data } = await supabase.from('students').select('photo_path').eq('id', id).maybeSingle()
  const mime = data?.photo_path && mimeForPath(data.photo_path)
  if (!mime) return missing()
  const { data: file, error } = await supabase.storage.from('students').download(data.photo_path)
  if (error) return missing()
  return new Response(file, { headers: { 'content-type': mime, 'cache-control': 'private, no-store' } })
}
