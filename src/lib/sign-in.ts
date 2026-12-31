// The sign-in service knows people by email. Parents sign in with a mobile number, which is
// kept as an address that no mail can ever reach.
const MOBILE_DOMAIN = '@mobile.invalid'

/** The digits of a mobile number, without India's code. Other countries keep theirs. Null when it is not a whole number. */
export function mobileDigits(text: string): string | null {
  if (!/^[0-9+() .-]+$/.test(text.trim())) return null
  const digits = text.replace(/\D/g, '').replace(/^00/, '').replace(/^0(?=\d{10}$)/, '').replace(/^91(?=\d{10}$)/, '')
  return /^\d{10,15}$/.test(digits) ? digits : null
}

export const mobileEmail = (digits: string) => digits + MOBILE_DOMAIN

/** What the sign-in service calls the person who typed this, or null when it is neither an email nor a mobile number. */
export function signInEmail(text: string): string | null {
  if (text.includes('@')) return text.trim().toLowerCase()
  const digits = mobileDigits(text)
  return digits && mobileEmail(digits)
}

/** What the person types to sign in. */
export const signInName = (email: string) => (email.endsWith(MOBILE_DOMAIN) ? email.slice(0, -MOBILE_DOMAIN.length) : email)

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
