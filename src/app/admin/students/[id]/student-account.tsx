import { formatDate } from '@/lib/dates'
import { findStudentAccount } from '@/lib/parent-accounts'
import { createClient } from '@/lib/supabase/server'
import { StudentAccountForm } from './student-account-form'

/** The student's own sign-in, with the admission number. */
export async function StudentAccount({ studentId, active }: { studentId: string; active: boolean }) {
  const found = await findStudentAccount(await createClient(), studentId)
  if (!found || (!found.account && !active)) return null
  return (
    <section aria-labelledby="own-account">
      <h2 id="own-account" className="text-xl font-bold">Student’s own account</h2>
      <p>{!found.account ? 'This student cannot sign in yet.' : `Signs in with ${found.admission_no}. ${found.last_sign_in_at ? `Last signed in on ${formatDate(found.last_sign_in_at)}.` : 'Not signed in yet.'}`}</p>
      <StudentAccountForm id={studentId} name={found.full_name} exists={Boolean(found.account)} />
    </section>
  )
}
