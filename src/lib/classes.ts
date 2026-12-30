/** "A, B, C" or "A B C" typed in one go. A name with a space, such as "Red House", needs commas. */
export function parseSectionNames(input: string): string[] {
  const parts = input.includes(',') || input.includes('\n') ? input.split(/[,\n]/) : input.split(/\s+/)
  const seen = new Set<string>()
  return parts
    .map((part) => part.trim().replace(/\s+/g, ' '))
    // A lone letter is a section letter, and those are written as capitals.
    .map((part) => (/^[a-z]$/.test(part) ? part.toUpperCase() : part))
    .filter((part) => part && !seen.has(part.toLowerCase()) && seen.add(part.toLowerCase()))
}

/** A short code when the admin leaves it empty: Mathematics is MAT, Social Science is SS, Physics practical is PHY-P. */
export function subjectCode(name: string, type: string): string {
  const words = name.normalize('NFKD').replace(/[^a-zA-Z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  const base = words.length > 1 ? words.map((word) => word[0]).join('').slice(0, 5) : words[0].slice(0, 3)
  return base.toUpperCase() + (type === 'Practical' ? '-P' : '')
}

/** 2026-2027, or 2026 when the year starts and ends in the same calendar year. */
export const yearName = (start: string, end: string) =>
  start.slice(0, 4) === end.slice(0, 4) ? start.slice(0, 4) : `${start.slice(0, 4)}-${end.slice(0, 4)}`

/** The next year to suggest: straight after the last one, or April to March around today. */
export function suggestYear(today: string, lastEnd?: string): { start: string; end: string } {
  const day = (value: string, shift: number, years = 0) => {
    const date = new Date(`${value}T00:00:00Z`)
    date.setUTCFullYear(date.getUTCFullYear() + years)
    date.setUTCDate(date.getUTCDate() + shift)
    return date.toISOString().slice(0, 10)
  }
  const year = Number(today.slice(0, 4)) - (today.slice(5) < '04-01' ? 1 : 0)
  const start = lastEnd ? day(lastEnd, 1) : `${year}-04-01`
  return { start, end: day(start, -1, 1) }
}
