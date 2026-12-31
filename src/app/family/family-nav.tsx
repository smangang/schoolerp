'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

const PAGES = [
  { path: '', label: 'Overview' },
  { path: '/homework', label: 'Homework' },
  { path: '/quizzes', label: 'Quizzes' },
  { path: '/attendance', label: 'Attendance' },
  { path: '/timetable', label: 'Timetable' },
  { path: '/fees', label: 'Fees', only: 'parent' },
  { path: '/results', label: 'Results' },
  { path: '/id-card', label: 'ID card', only: 'student' },
]
/** Someone who has left has no more homework, quizzes, lessons or ID card. */
const ENDED = ['/homework', '/quizzes', '/timetable', '/id-card']

/** The children, when there is more than one, and the screens of the one being looked at. */
export function FamilyNav({ student, family }: { student: boolean; family: { id: string; name: string; here: boolean }[] }) {
  const [, , id, page] = usePathname().split('/')
  const child = family.find((one) => one.id === id)
  if (!child) return <div className="h-2" />
  const pages = (one: { here: boolean }) => PAGES.filter(({ path, only }) => (!only || only === (student ? 'student' : 'parent')) && (one.here || !ENDED.includes(path)))
  // Choosing another child stays on the same screen.
  const same = (one: { here: boolean }) => (page && pages(one).some(({ path }) => path === `/${page}`) ? `/${page}` : '')
  return (
    <>
      {family.length > 1 && (
        <nav aria-label="Children" className="mx-auto flex max-w-5xl flex-wrap gap-2 px-4 pt-2 sm:px-6">
          {family.map((one) => (
            <Link key={one.id} href={`/family/${one.id}${same(one)}`} aria-current={one.id === id ? 'true' : undefined} className={cn('max-w-full truncate rounded-md border-2 border-primary-foreground px-3 py-1 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-signal', one.id === id ? 'bg-primary-foreground text-primary' : 'hover:bg-white/15')}>{one.name}</Link>
          ))}
        </nav>
      )}
      <nav aria-label="Portal" className="mx-auto flex max-w-5xl flex-wrap gap-x-5 px-4 sm:px-6">
        {pages(child).map(({ path, label }) => {
          const current = (page ? `/${page}` : '') === path
          return <Link key={path} href={`/family/${id}${path}`} aria-current={current ? 'page' : undefined} className={cn('border-b-4 py-2 outline-none hover:border-primary-foreground/50 focus-visible:border-signal', current ? 'border-primary-foreground font-bold' : 'border-transparent')}>{label}</Link>
        })}
      </nav>
    </>
  )
}
