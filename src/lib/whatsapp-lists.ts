import { mobileDigits } from './sign-in.ts'

export const MOST_WORDS = 600

export interface ListSize { key: string; name: string; people: number; numbers: number }
export interface Person { kind: 'student' | 'teaching' | 'nonteaching'; class: string | null; name: string; detail: string; number: string | null; blocked: 'none' | 'off' | 'demo' | null }

const FIXED = ['everyone', 'families', 'staff', 'teaching', 'nonteaching']
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const isList = (key: unknown): key is string => typeof key === 'string' && (FIXED.includes(key) || UUID.test(key))

export const BLOCKED: Record<NonNullable<Person['blocked']>, string> = { none: 'No mobile number on the record', off: 'Wants no messages', demo: 'Demo record, gets no messages' }

/** What was typed on one line, as WhatsApp takes it, or what is wrong with it. */
export function checkNotice(text: unknown): { error: string } | { value: string } {
  const value = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : ''
  if (!value) return { error: 'Write the notice first.' }
  if (value.length > MOST_WORDS) return { error: `Shorten the notice to ${MOST_WORDS} letters. It has ${value.length}.` }
  return { value }
}

/** One entry for each number. A parent with several children is one contact who carries all their names. */
export function contacts(people: Person[]): { name: string; number: string }[] {
  const found = new Map<string, string[]>()
  for (const { kind, class: room, name, number, blocked } of people) {
    if (blocked || !number) continue
    // The list comes first, so that searching for "Class 5" in WhatsApp finds all of them.
    const called = kind === 'student' ? `${room} ${name} (parent)` : `${kind === 'teaching' ? 'Teaching staff' : 'Non-teaching staff'} ${name}`
    found.set(number, [...(found.get(number) ?? []), called])
  }
  return [...found].map(([number, names]) => ({ number, name: names.join(', ') }))
}

const escape = (text: string) => text.replace(/\s+/g, ' ').replace(/[\\;,]/g, '\\$&')

/** vCard lines may hold 75 bytes. The rest goes on, after a space. */
function fold(line: string): string {
  const parts: string[] = []
  let part = '', size = 0
  for (const letter of line) {
    const bytes = new TextEncoder().encode(letter).length
    if (size + bytes > 74) {
      parts.push(part)
      part = ''
      size = 0
    }
    part += letter
    size += bytes
  }
  return [...parts, part].join('\r\n ')
}

/** A contact file that Android and iPhone both open. */
export const vcards = (list: { name: string; number: string }[], school: string) => list.map(({ name, number }) =>
  ['BEGIN:VCARD', 'VERSION:3.0', `N:;${escape(name)};;;`, `FN:${escape(name)}`, `ORG:${escape(school)}`, `TEL;TYPE=CELL:+${number}`, 'END:VCARD'].map(fold).join('\r\n') + '\r\n').join('')

/** +91 98765 43210 */
export function showNumber(number: string): string {
  const digits = mobileDigits(`+${number}`)
  return digits?.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : `+${number}`
}

export interface Progress { people: number; waiting: number; sent: number; failed: number; read: number }
export function describeProgress({ people, waiting, sent, failed, read }: Progress): string {
  const parts = [waiting && `${waiting} waiting`, failed && `${failed} not sent`, read && `${read} read`].filter(Boolean)
  return `${sent} of ${people} sent${parts.length ? `, ${parts.join(', ')}` : ''}`
}
