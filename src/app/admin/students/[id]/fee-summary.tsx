import Link from 'next/link'
import { getAccount } from '@/app/fees/data'
import { money } from '@/lib/fees'

export async function FeeSummary({ studentId }: { studentId: string }) {
  const account = await getAccount(studentId)
  if (!account) return null
  return (
    <section aria-labelledby="fees">
      <h2 id="fees" className="text-xl font-bold">Fees</h2>
      <p>{account.balance ? `Owes ${money(account.balance)}` : 'Nothing owed'}{account.overdue > 0 && <span className="text-destructive">, {money(account.overdue)} overdue</span>}</p>
      <p><Link href={`/fees/student/${studentId}`} className="text-primary underline underline-offset-4">Open the fee account</Link></p>
    </section>
  )
}
