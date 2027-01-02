import { isDate, today } from './dates.ts'

export const MAX_FILES = 5
export const MAX_FILE_BYTES = 10 * 1024 * 1024
/** All files of one homework together, below the limit for one request. */
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024
/** Notes have no due date, and stay on the first page this long. */
export const NOTES_DAYS = 14

export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export interface HomeworkText { title: string; description: string | null; due_date: string | null }

/** `before` is the due date already saved, which may lie in the past. */
export function checkHomework(form: FormData, before: string | null = null, now = today()): { value: HomeworkText } | { error: string } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  }
  const title = text('title').replace(/\s+/g, ' '), description = text('description'), due = text('due_date')
  if (!title || title.length > 120) return { error: 'Enter a title, up to 120 letters.' }
  if (description.length > 4000) return { error: 'Shorten the instructions to 4,000 letters, or attach a file.' }
  if (due && !isDate(due)) return { error: 'Check the due date.' }
  if (due && due !== before && due < now) return { error: 'The due date has already passed.' }
  if (due > addDays(now, 366)) return { error: 'The due date is more than a year away.' }
  return { value: { title, description: description || null, due_date: due || null } }
}

/** The first problem with files about to be sent, or null. `kept` is how many are already saved. */
export function checkFiles(files: { size: number; name: string }[], kept = 0, most = MAX_FILE_BYTES): string | null {
  if (files.length + kept > MAX_FILES) return `Attach up to ${MAX_FILES} files.`
  const large = files.find(({ size }) => size > most)
  if (large) return `${large.name} is larger than ${most / 1024 / 1024} MB.`
  if (files.reduce((total, { size }) => total + size, 0) > MAX_TOTAL_BYTES) return 'The files are larger than 20 MB together. Add some of them later with Change.'
  return null
}

const DAY = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
export function dueLabel(due: string | null, now = today()): string {
  if (!due) return 'Notes'
  if (due === now) return 'Due today'
  if (due === addDays(now, 1)) return 'Due tomorrow'
  return `${due < now ? 'Was due' : 'Due'} ${DAY.format(new Date(`${due}T00:00:00Z`))}`
}

/** "Photo 1", "Photo 2", "PDF 1", because phones name every photo alike. */
export function fileLabels(paths: string[]): { name: string; label: string }[] {
  const seen: Record<string, number> = {}
  return paths.map((path) => {
    const kind = path.endsWith('.pdf') ? 'PDF' : 'Photo'
    seen[kind] = (seen[kind] ?? 0) + 1
    return { name: path.split('/').pop()!, label: `${kind} ${seen[kind]}` }
  })
}
