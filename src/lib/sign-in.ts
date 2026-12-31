// The sign-in service knows people by email. Parents sign in with a mobile number and students with
// their admission number, which are kept as addresses that no mail can ever reach.
const MOBILE_DOMAIN = '@mobile.invalid'
const STUDENT_DOMAIN = '@student.invalid'

/** The digits of a mobile number, without India's code. Other countries keep theirs. Null when it is not a whole number. */
export function mobileDigits(text: string): string | null {
  if (!/^[0-9+() .-]+$/.test(text.trim())) return null
  const digits = text.replace(/\D/g, '').replace(/^00/, '').replace(/^0(?=\d{10}$)/, '').replace(/^91(?=\d{10}$)/, '')
  return /^\d{10,15}$/.test(digits) ? digits : null
}

export const mobileEmail = (digits: string) => digits + MOBILE_DOMAIN

/** SCH/2026/009 as sch_2f2026_2f009. Capitals and extra spaces make no difference. */
export function studentEmail(admissionNo: string): string {
  const plain = admissionNo.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
  const safe = plain.replace(/[^a-z0-9-]/gu, (letter) => [...new TextEncoder().encode(letter)].map((byte) => `_${byte.toString(16).padStart(2, '0')}`).join(''))
  return safe + STUDENT_DOMAIN
}

/**
 * What the sign-in service may call the person who typed this, likeliest first. A long number can be
 * a mobile number or an admission number, so there can be two.
 */
export function signInEmails(text: string): string[] {
  if (text.includes('@')) return [text.trim().toLowerCase()]
  const digits = mobileDigits(text)
  return [...(digits ? [mobileEmail(digits)] : []), ...(text.trim() ? [studentEmail(text)] : [])]
}

/** What the person types to sign in. */
export function signInName(email: string): string {
  if (email.endsWith(MOBILE_DOMAIN)) return email.slice(0, -MOBILE_DOMAIN.length)
  if (email.endsWith(STUDENT_DOMAIN)) return decodeURIComponent(email.slice(0, -STUDENT_DOMAIN.length).replaceAll('_', '%'))
  return email
}

export const RELATIONSHIPS = ['Father', 'Mother', 'Guardian'] as const
export type Relationship = (typeof RELATIONSHIPS)[number]

export interface ParentInput { full_name: string; mobile: string; relationship: Relationship }

export function parseParent(form: FormData): { error: string } | { value: ParentInput } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  }
  const full_name = text('full_name'), mobile = mobileDigits(text('mobile'))
  const relationship = RELATIONSHIPS.find((value) => value === text('relationship'))
  if (!full_name || full_name.length > 200) return { error: 'Enter the parent’s full name.' }
  if (!mobile) return { error: 'Enter the whole mobile number, 10 digits.' }
  if (!relationship) return { error: 'Choose father, mother or guardian.' }
  return { value: { full_name, mobile, relationship } }
}
