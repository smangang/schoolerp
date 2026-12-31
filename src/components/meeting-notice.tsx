import Link from 'next/link'
import { formatDate, today } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'

/** The menu of a phone has no room for Meetings, so teachers find the next one above every screen. */
export async function MeetingNotice() {
  const { data } = await (await createClient()).from('meetings').select('id, title, held_on').gte('held_on', today()).order('held_on').order('starts').limit(1).maybeSingle<{ id: string; title: string; held_on: string }>()
  if (!data) return null
  return (
    <p className="border-b bg-card print:hidden">
      <span className="mx-auto block max-w-5xl px-4 py-2 break-words sm:px-6">
        {data.title} on {formatDate(data.held_on)}. <Link href={`/meetings/${data.id}`} className="font-semibold text-primary underline underline-offset-4">Open your times</Link>
      </span>
    </p>
  )
}
