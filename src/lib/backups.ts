const NAME = /^school-backup-(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})\.tar$/
const DAY = 24 * 60 * 60_000

/** When a backup was made, from its file name, or null when the file is something else. */
export function backupTime(name: string): string | null {
  const match = name.match(NAME)
  if (!match) return null
  const time = new Date(`${match[1]}T${match[2]}:${match[3]}:00+05:30`)
  return Number.isNaN(time.getTime()) ? null : time.toISOString()
}

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const mb = bytes / (1024 * 1024)
  return mb < 1000 ? `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB` : `${(mb / 1024).toFixed(1)} GB`
}

/** Two days allow for a Sunday with the PC off. */
export const isOverdue = (last: string | null, now = Date.now()) => !last || now - Date.parse(last) > 2 * DAY
/** Copies kept elsewhere should be at most a week old. */
export const isCopyOld = (last: string | null, now = Date.now()) => !last || now - Date.parse(last) > 7 * DAY
