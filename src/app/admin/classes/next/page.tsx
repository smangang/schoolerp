import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { getClassOptions } from '@/lib/class-options'
import { formatDate, formatDateTime, today } from '@/lib/dates'
import { describeMove, type NextYear, type Plan } from '@/lib/next-year'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { SectionPlan, StartYear, UndoYear } from './plan-forms'

export const metadata: Metadata = { title: 'Next school year' }
const LINK = 'text-primary underline underline-offset-4'

export default async function NextYearPage() {
  const [{ data, error }, classes] = await Promise.all([(await createClient()).rpc('next_year_plan'), getClassOptions()])
  if (error) throw new Error(`Reading the plan for the next school year failed: ${error.message}`)
  const { year, next, plan, last } = data as NextYear

  /** Where the section goes when nothing else is chosen. The same rule as app.next_places. */
  const usual = (classId: string, sectionId: string | null) => {
    const at = classes.findIndex(({ id }) => id === classId)
    const above = classes[at + 1]
    if (!above) return 'Leave the school'
    const own = classes[at].sections.find(({ id }) => id === sectionId)?.section_name.toLowerCase()
    const section = own && (above.sections.find(({ section_name }) => section_name.toLowerCase() === own) ?? (above.sections.length === 1 ? above.sections[0] : null))
    return section ? `Go to ${above.name} ${section.section_name}` : `Go to ${above.name}, no section yet`
  }
  const warnings = plan && year && next ? listWarnings(plan, year, next) : []
  const backupOld = !plan?.backup_at || Date.now() - Date.parse(plan.backup_at) > 86_400_000

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/classes" className={LINK}>All classes</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Next school year</h1>

      {last && (
        <section aria-labelledby="done" className="my-6 max-w-3xl space-y-4 border-l-4 border-open bg-card px-5 py-4">
          <h2 id="done" className="text-xl font-bold">{last.to} started on {formatDateTime(last.moved_at)}</h2>
          <p>{describeMove(last, true)}</p>
          <div>
            <p className="font-semibold">What to do now</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Set <Link href="/fees/structure" className={LINK}>what each class pays</Link>. You can copy the fees of {last.from}. Fees for chosen students only, such as the bus, need their students chosen again.</li>
              <li>Check the class teachers and subject teachers under <Link href="/admin/classes" className={LINK}>Classes</Link>, and the <Link href="/timetable" className={LINK}>timetable</Link>. They stay as they were.</li>
              <li>Print new <Link href="/admin/students/id-cards" className={LINK}>ID cards</Link>.</li>
            </ul>
          </div>
          {last.can_undo ? (
            <div className="space-y-2">
              <p>Something wrong? The move can be undone for 14 days, as long as no attendance is marked, no bills are made and no exam is added in the new year.</p>
              <UndoYear from={last.from} />
            </div>
          ) : <p className="text-muted-foreground">The move cannot be undone any more. {last.problem}</p>}
        </section>
      )}

      {!year ? <Empty text="Set the school year first." label="School years" />
        : !next || !plan ? <Empty text={`Add the school year after ${year.name} to plan the move.`} label="Add the next school year" />
          : (
            <>
              <p className="mb-6 max-w-3xl text-muted-foreground">Plan here who goes where when {next.name} begins. You can come back and change it on any day. Nothing happens to the classes until you start the year.</p>
              <div className="grid items-start gap-x-14 gap-y-10 md:grid-cols-[1fr_20rem]">
                <section aria-labelledby="plan" className="space-y-3">
                  <h2 id="plan" className="text-xl font-bold">Where each section goes</h2>
                  <p>Open the students of a section to choose who stays, leaves or goes to another section.</p>
                  {plan.sections.length
                    ? <SectionPlan year={next.id} classes={classes} sections={plan.sections.map((row) => ({ ...row, usual: usual(row.class_id, row.section_id) }))} />
                    : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">There are no students yet.</p>}
                </section>

                <aside className="space-y-8">
                  {warnings.length > 0 && (
                    <section aria-labelledby="check" className="space-y-2 border-l-4 border-wait bg-card px-4 py-3">
                      <h2 id="check" className="text-xl font-bold">Check first</h2>
                      <ul className="space-y-3">{warnings.map(({ text, href, label }) => <li key={text}>{text} {href && <Link href={href} className={LINK}>{label}</Link>}</li>)}</ul>
                    </section>
                  )}
                  <section aria-labelledby="into">
                    <h2 id="into" className="mb-2 text-xl font-bold">Classes in {next.name}</h2>
                    {plan.into.length > 0 && (
                      <ul className="divide-y rounded-lg border bg-card">
                        {plan.into.map(({ name, section_id, capacity, students }) => {
                          const full = capacity !== null && students > capacity
                          return <li key={`${name}${section_id}`} className="flex justify-between gap-4 px-4 py-2"><span className={cn(!section_id && 'text-wait')}>{name}{!section_id && ', no section'}</span><span className={cn('tabular-nums', full && 'font-semibold text-destructive')}>{students}{full && `, room for ${capacity}`}</span></li>
                        })}
                      </ul>
                    )}
                    {plan.leave > 0 && <p className="mt-2 text-muted-foreground">{plan.leave === 1 ? '1 student leaves' : `${plan.leave} students leave`} the school. Their records stay, with the status “Passed out”.</p>}
                  </section>
                  <section aria-labelledby="start" className="space-y-3">
                    <h2 id="start" className="text-xl font-bold">Start {next.name}</h2>
                    <p>{describeMove(plan)}</p>
                    {backupOld && <p className="text-destructive">The newest backup is more than a day old. <Link href="/admin/settings/backups" className={LINK}>Make one first</Link></p>}
                    <StartYear year={next.id} name={next.name} counts={{ up: plan.up, stay: plan.stay, leave: plan.leave }} warnings={warnings.length} blocked={backupOld} />
                  </section>
                </aside>
              </div>
            </>
          )}
    </main>
  )
}

function Empty({ text, label }: { text: string; label: string }) {
  return (
    <div className="mt-6 max-w-2xl space-y-4 rounded-lg border border-dashed border-input p-6">
      <p className="text-muted-foreground">{text}</p>
      <Link href="/admin/classes/years" className={buttonVariants()}>{label}</Link>
    </div>
  )
}

function listWarnings(plan: Plan, year: { name: string; end_date: string }, next: { name: string; start_date: string }) {
  const list: { text: string; href?: string; label?: string }[] = []
  if (today() < next.start_date) list.push({ text: `${next.name} begins on ${formatDate(next.start_date)}. If you start it now, attendance from today on is marked in the new classes.` })
  if (plan.exams.length) list.push({ text: `Not published yet: ${plan.exams.join(', ')}. No more marks can be entered for students who have moved.`, href: '/exams', label: 'Open exams' })
  if (plan.report_open) list.push({ text: `The year report cards of ${year.name} are not published.`, href: '/exams', label: 'Open exams' })
  if (plan.bills) list.push({ text: `${plan.bills === 1 ? '1 regular bill' : `${plan.bills} regular bills`} of ${year.name} ${plan.bills === 1 ? 'was' : 'were'} never made. That is not possible after the move.`, href: '/fees/bills', label: 'Make bills' })
  if (plan.recent) list.push({ text: `${plan.recent === 1 ? '1 student was' : `${plan.recent} students were`} added in the last 60 days. Those who were admitted for ${next.name} must stay in their class.`, href: '/admin/classes/next/new', label: 'Look at them' })
  if (plan.into.some(({ section_id }) => !section_id)) list.push({ text: 'Some students would have no section. Teachers cannot see them until they have one.' })
  return list
}
