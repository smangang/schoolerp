import Link from 'next/link'
import { CERTIFICATE_LABEL, SINGLE_TYPES, type CertificateType } from '@/lib/certificates'
import type { StudentStatus } from '@/lib/students'
import { createClient } from '@/lib/supabase/server'

const link = 'text-primary underline underline-offset-4'

/** Links to print the ID card and make certificates, and the certificates already given. */
export async function Papers({ studentId, status }: { studentId: string; status: StudentStatus }) {
  const { data, error } = await (await createClient()).from('certificates').select('id, type, serial_no, cancelled_at, award:details->fields->>award, event:details->fields->>event').eq('student_id', studentId)
    .order('created_at', { ascending: false }).limit(20).returns<{ id: string; type: CertificateType; serial_no: string; cancelled_at: string | null; award: string | null; event: string | null }[]>()
  if (error) throw new Error(`Reading certificates failed: ${error.message}`)
  const possible = SINGLE_TYPES.filter((type) => (type === 'Bonafide' ? status === 'Active' : type === 'TC' ? status !== 'TC_Issued' : true))
  return (
    <section aria-labelledby="papers">
      <h2 id="papers" className="text-xl font-bold">ID card and certificates</h2>
      <ul>
        {status === 'Active' && <li><a href={`/admin/students/id-cards/pdf?student=${studentId}`} target="_blank" className={link}>Print the ID card</a></li>}
        {possible.map((type) => <li key={type}><Link href={`/admin/students/${studentId}/certificate?type=${type}`} className={link}>Make {type === 'Event' ? 'an' : 'a'} {CERTIFICATE_LABEL[type].toLowerCase()}</Link></li>)}
      </ul>
      {data.length > 0 && (
        <ul className="mt-2">
          {data.map((row) => <li key={row.id} className="border-t py-1.5"><Link href={`/admin/students/certificates/${row.id}`} className={link}>{row.serial_no}</Link>, {row.event ? `${row.award}, ${row.event}` : CERTIFICATE_LABEL[row.type].toLowerCase()}{row.cancelled_at && <span className="text-destructive"> cancelled</span>}</li>)}
        </ul>
      )}
    </section>
  )
}
