import { HOMEWORK, type Homework } from '@/app/homework/data'
import { buttonVariants } from '@/components/ui/button'
import { today } from '@/lib/dates'
import { paperName } from '@/lib/exams'
import { addDays, dueLabel, fileLabels, NOTES_DAYS } from '@/lib/homework'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import type { Child } from './data'

/** Homework of one child's class. `past` is what the Homework screen of the staff calls past too. */
export async function getChildHomework({ class_id, section_id }: Child, { past = false, page = 1, size = 20 } = {}) {
  const now = today(), oldest = addDays(now, -NOTES_DAYS)
  const { data, error, count } = await (await createClient()).from('homework').select(HOMEWORK, { count: 'exact' })
    .eq('class_id', class_id).or(section_id ? `section_id.is.null,section_id.eq.${section_id}` : 'section_id.is.null')
    .or(past ? `due_date.lt.${now},and(due_date.is.null,assigned_on.lt.${oldest})` : `due_date.gte.${now},and(due_date.is.null,assigned_on.gte.${oldest})`)
    .order(past ? 'assigned_on' : 'due_date', { ascending: !past, nullsFirst: false }).order('created_at', { ascending: false }).order('id')
    .range((page - 1) * size, page * size - 1).returns<Homework[]>()
  // PGRST103: a page after the last one.
  if (error && error.code !== 'PGRST103') throw new Error(`Reading homework failed: ${error.message}`)
  return { rows: data ?? [], count: count ?? 0 }
}

export function HomeworkList({ rows }: { rows: Homework[] }) {
  const now = today()
  return (
    <ul className="space-y-4">
      {rows.map((row) => (
        <li key={row.id} className="rounded-lg border bg-card px-5 py-4">
          <p className="flex flex-wrap justify-between gap-x-6">
            <span className="font-semibold">{paperName(row.subjects)}</span>
            <span className={cn(row.due_date === now || row.due_date === addDays(now, 1) ? 'font-semibold text-wait' : 'text-muted-foreground')}>{dueLabel(row.due_date, now)}</span>
          </p>
          <h2 className="mt-1 text-xl font-bold break-words">{row.title}</h2>
          {row.description && <p className="mt-1 break-words whitespace-pre-line">{row.description}</p>}
          {row.attachment_paths.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {fileLabels(row.attachment_paths).map(({ name, label }) => <li key={name}><a href={`/family/homework/${row.id}/files/${name}`} target="_blank" className={buttonVariants({ variant: 'outline', size: 'sm' })}>{label}</a></li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}
