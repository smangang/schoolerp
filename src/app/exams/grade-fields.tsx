import { Input } from '@/components/ui/input'
import { MAX_GRADES, type Grade } from '@/lib/exams'

export function GradeFields({ grades, note, prefix = '' }: { grades: Grade[]; note: string; prefix?: string }) {
  return (
    <fieldset>
      <legend className="text-xl font-bold">Grades</legend>
      <p className="mb-3 text-muted-foreground">Each grade starts at its percentage and runs up to the next one. {note}</p>
      <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {Array.from({ length: MAX_GRADES }, (_, i) => (
          <li key={i} className="flex items-center gap-3">
            <Input name={`${prefix}grade-${i}`} aria-label={`Grade ${i + 1}`} defaultValue={grades[i]?.grade} maxLength={12} className="w-24" />
            from
            <Input name={`${prefix}from-${i}`} aria-label={`Grade ${i + 1} starts from %`} type="number" min={0} max={100} defaultValue={grades[i]?.from} className="w-24" />%
          </li>
        ))}
      </ul>
    </fieldset>
  )
}
