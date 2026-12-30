import { randomInt } from 'node:crypto'
import { isStaffRole, type StaffRole } from './staff-roles.ts'

export const MIN_PASSWORD = 10
// bcrypt, which stores the password, ignores everything after 72 bytes.
export const passwordFits = (password: string) =>
  password.length >= MIN_PASSWORD && Buffer.byteLength(password) <= 72

// Without 0/o and 1/l/i, because these are read out and copied by hand.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'

/** Such as h7kd-qmx3-wtpa. About 59 bits, and replaced at the first sign-in. */
export function temporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  return [group(), group(), group()].join('-')
}

export interface StaffInput {
  full_name: string
  email: string
  phone: string | null
  role: StaffRole
}

export function parseStaff(form: FormData): { error: string } | { value: StaffInput } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  }
  const [full_name, email, phone, role] = [text('full_name'), text('email').toLowerCase(), text('phone'), text('role')]
  if (!full_name || full_name.length > 200) return { error: 'Enter the person’s full name.' }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a full email address.' }
  if (phone && !/^[0-9+() -]{6,20}$/.test(phone)) return { error: 'Check the phone number, or leave it empty.' }
  if (!isStaffRole(role)) return { error: 'Choose what this person does.' }
  return { value: { full_name, email, phone: phone || null, role } }
}
