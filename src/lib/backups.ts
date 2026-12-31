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

/** Copies in the cloud should be at most three days old. */
export const isCloudOld = (last: string | null, now = Date.now()) => !last || now - Date.parse(last) > 3 * DAY

const SUFFIX = '.enc'
/** The name of a backup's locked copy in the cloud. */
export const cloudName = (file: string) => file + SUFFIX
/** The backup a file in the cloud is a copy of, or null when it is something else. */
export const backupOf = (name: string) => (name.endsWith(SUFFIX) && backupTime(name.slice(0, -SUFFIX.length)) ? name.slice(0, -SUFFIX.length) : null)

/** Which backups are no longer needed: the rule of to_remove in backup/common.sh. Keeps everything from the last 2 days, then the last one of 7 days, 5 weeks and 12 months. */
export function toRemove(files: string[], now = Date.now()): string[] {
  const limits = { day: 7, week: 5, month: 12 }
  const seen = { day: new Set<string>(), week: new Set<string>(), month: new Set<string>() }
  return files.filter(backupTime).sort().reverse().filter((file) => {
    const day = file.slice(14, 24)
    const monday = new Date(`${day}T00:00:00Z`)
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
    let keep = now - Date.parse(backupTime(file)!) < 2 * DAY
    for (const [kind, period] of [['day', day], ['week', monday.toISOString()], ['month', day.slice(0, 7)]] as const) {
      if (seen[kind].has(period) || seen[kind].size >= limits[kind]) continue
      seen[kind].add(period)
      keep = true
    }
    return !keep
  })
}
