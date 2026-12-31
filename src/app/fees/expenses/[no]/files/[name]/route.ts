import { mimeForPath } from '@/lib/file-type'
import { createClient } from '@/lib/supabase/server'
import { getExpense } from '../../../data'

/** A bill of one expense. Row-level security lets only the office read the expense and the file. */
export async function GET(_: Request, { params }: { params: Promise<{ no: string; name: string }> }) {
  const { no, name } = await params
  const expense = await getExpense(no)
  const path = expense?.bill_paths.find((saved) => saved === `${expense.id}/${name}`)
  const mime = path && mimeForPath(path)
  if (!mime) return new Response('Not found', { status: 404 })
  const { data, error } = await (await createClient()).storage.from('expenses').download(path)
  if (error) return new Response('Not found', { status: 404 })
  return new Response(data, { headers: { 'content-type': mime, 'cache-control': 'private, no-store' } })
}
