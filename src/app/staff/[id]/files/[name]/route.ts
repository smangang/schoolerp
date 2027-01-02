import { mimeForPath } from '@/lib/file-type'
import { createClient } from '@/lib/supabase/server'
import { getBackground } from '../../../data'

/** A file of a qualification, an earlier job or a document. Row-level security lets only HR and the super admin read the entry and the file. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await params
  const { education, jobs, documents } = await getBackground(id)
  const path = [...education, ...jobs, ...documents].flatMap(({ file_paths }) => file_paths).find((saved) => saved.split('/').pop() === name)
  const mime = path && mimeForPath(path)
  if (!mime) return new Response('Not found', { status: 404 })
  const { data, error } = await (await createClient()).storage.from('staff').download(path)
  if (error) return new Response('Not found', { status: 404 })
  return new Response(data, { headers: { 'content-type': mime, 'cache-control': 'private, no-store' } })
}
