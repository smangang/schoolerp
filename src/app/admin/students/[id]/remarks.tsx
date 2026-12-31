import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

/** For the super admin. Remarks are between teachers and the head, so the office does not see them. */
export async function Remarks({ studentId }: { studentId: string }) {
  const { count, error } = await (await createClient()).from('student_remarks').select('id', { count: 'exact', head: true }).eq('student_id', studentId)
  if (error) throw new Error('Counting remarks failed')
  return (
    <section aria-labelledby="remarks">
      <h2 id="remarks" className="text-xl font-bold">Teachers’ remarks</h2>
      <p>{count ? `${count} so far` : 'None yet'}. <Link href={`/remarks/student/${studentId}`} className="text-primary underline underline-offset-4">{count ? 'Open remarks' : 'Write a remark'}</Link></p>
    </section>
  )
}
