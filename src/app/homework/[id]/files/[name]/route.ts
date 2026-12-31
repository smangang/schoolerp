import { mimeForPath } from '@/lib/file-type'
import { createClient } from '@/lib/supabase/server'
import { getHomework } from '../../../data'

/** A file of one homework. Row-level security decides who may see the homework and the file. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await params
  const path = (await getHomework(id))?.attachment_paths.find((saved) => saved === `${id}/${name}`)
  const mime = path && mimeForPath(path)
  if (!mime) return new Response('Not found', { status: 404 })
  const { data, error } = await (await createClient()).storage.from('homework').download(path)
  if (error) return new Response('Not found', { status: 404 })
  return new Response(data, { headers: { 'content-type': mime, 'cache-control': 'private, no-store' } })
}
