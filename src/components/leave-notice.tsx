import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

/** The menu has no room for Leave, so the super admin hears of waiting requests on every screen. */
export async function LeaveNotice() {
  const { count } = await (await createClient()).from('staff_leave').select('id', { count: 'exact', head: true }).eq('status', 'Pending')
  if (!count) return null
  return (
    <p className="border-b bg-card print:hidden">
      <span className="mx-auto block max-w-5xl px-4 py-2 sm:px-6">
        {count === 1 ? '1 leave request is' : `${count} leave requests are`} waiting. <Link href="/leave" className="font-semibold text-primary underline underline-offset-4">Open Leave</Link>
      </span>
    </p>
  )
}
