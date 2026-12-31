import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getMyCovers } from '@/app/timetable/data'
import { today } from '@/lib/dates'

/** Lessons still to come today that nobody takes, on every screen of the super admin. */
export async function CoverNotice() {
  const { data } = await (await createClient()).rpc('uncovered_lessons')
  if (!data) return null
  return <Line text={`${data === 1 ? '1 lesson' : `${data} lessons`} today ${data === 1 ? 'has' : 'have'} no teacher.`} href="/timetable/cover" link="Choose substitutes" />
}

/** For a teacher who takes lessons for others today. */
export async function MyCoverNotice() {
  const now = today()
  const count = (await getMyCovers()).filter(({ day }) => day === now).length
  if (!count) return null
  return <Line text={`You take ${count === 1 ? '1 lesson' : `${count} lessons`} for other teachers today.`} href="/timetable" link="Open Timetable" />
}

const Line = ({ text, href, link }: { text: string; href: string; link: string }) => (
  <p className="border-b bg-card print:hidden">
    <span className="mx-auto block max-w-5xl px-4 py-2 sm:px-6">{text} <Link href={href} className="font-semibold text-primary underline underline-offset-4">{link}</Link></span>
  </p>
)
