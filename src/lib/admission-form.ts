import { isDate, today } from './dates.ts'

export const DOCUMENTS = [
  { key: 'birth_certificate', label: 'Birth certificate' },
  { key: 'photo', label: 'Photo of the child' },
  { key: 'report_card', label: 'Last report card' },
  { key: 'transfer_certificate', label: 'Transfer certificate' },
] as const

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
export const GENDERS = ['Male', 'Female', 'Other'] as const

export const STATUSES = ['Inquiry', 'Applied', 'Test_Scheduled', 'Approved', 'Rejected'] as const
export type AdmissionStatus = (typeof STATUSES)[number]
export const STATUS_LABEL: Record<AdmissionStatus, string> = {
  Inquiry: 'New',
  Applied: 'Applied',
  Test_Scheduled: 'Test scheduled',
  Approved: 'Approved',
  Rejected: 'Rejected',
}

export interface AdmissionDocument {
  key: string
  path: string
  size: number
}

export interface AdmissionInput {
  applicant_name: string
  dob: string
  gender: string
  applying_class_id: string
  previous_school: string | null
  parent_name: string
  phone: string
  email: string | null
  address: string
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const isUuid = (value: string) => UUID.test(value)

/** Checks everything the browser checked, because the browser can be bypassed. */
export function parseAdmission(form: FormData, now = new Date()): { error: string } | { value: AdmissionInput } {
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  }
  const value: AdmissionInput = {
    applicant_name: text('applicant_name'),
    dob: text('dob'),
    gender: text('gender'),
    applying_class_id: text('applying_class_id'),
    previous_school: text('previous_school') || null,
    parent_name: text('parent_name'),
    phone: text('phone'),
    email: text('email') || null,
    address: text('address'),
  }
  if (!value.applicant_name || value.applicant_name.length > 200) return { error: 'Enter the child’s full name.' }
  if (!isDate(value.dob) || value.dob > today(now) || value.dob < '1980-01-01') return { error: 'Check the child’s date of birth.' }
  if (!(GENDERS as readonly string[]).includes(value.gender)) return { error: 'Choose the child’s gender.' }
  if (!isUuid(value.applying_class_id)) return { error: 'Choose the class you are applying for.' }
  if ((value.previous_school?.length ?? 0) > 200) return { error: 'Shorten the name of the previous school.' }
  if (!value.parent_name || value.parent_name.length > 200) return { error: 'Enter the parent or guardian’s name.' }
  if (!/^[0-9+() -]{6,20}$/.test(value.phone) || value.phone.replace(/\D/g, '').length < 6) {
    return { error: 'Enter a phone number the school can call.' }
  }
  if (value.email && (value.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))) {
    return { error: 'Check the email address, or leave it empty.' }
  }
  if (!value.address || value.address.length > 500) return { error: 'Enter your home address, up to 500 characters.' }
  return { value }
}
