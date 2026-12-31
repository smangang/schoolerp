import { formatDate } from '@/lib/dates'
import { signInName, type Relationship } from '@/lib/sign-in'
import { createClient } from '@/lib/supabase/server'
import type { StudentRecord } from './page'
import { ParentForms, type ParentAccount } from './parent-forms'

interface Row { id: string; full_name: string; email: string; relationship: Relationship; must_change_password: boolean; last_sign_in_at: string | null; other_children: string[] }

/** Who can follow this student in the portal. */
export async function ParentAccounts({ student }: { student: StudentRecord }) {
  const { data, error } = await (await createClient()).rpc('parent_accounts', { target_student: student.id })
  if (error) throw new Error(`Reading parent accounts failed: ${error.message}`)
  const parents: ParentAccount[] = (data as Row[]).map((row) => ({
    id: row.id, name: row.full_name, mobile: signInName(row.email), relationship: row.relationship, others: row.other_children,
    used: row.last_sign_in_at ? `Last signed in on ${formatDate(row.last_sign_in_at)}` : 'Not signed in yet',
  }))
  return (
    <section aria-labelledby="parents">
      <h2 id="parents" className="text-xl font-bold">Parent accounts</h2>
      <ParentForms student={{ id: student.id, name: student.full_name }} suggested={parents.length ? null : { name: student.guardian_name, mobile: student.guardian_phone }} parents={parents} />
    </section>
  )
}
