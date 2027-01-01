import { formatDate, isDate } from './dates.ts'
import { numberInWords } from './fees.ts'

export const CERTIFICATE_TYPES = ['TC', 'Provisional', 'Character', 'Bonafide', 'Event', 'Merit'] as const
export type CertificateType = (typeof CERTIFICATE_TYPES)[number]
export const CERTIFICATE_LABEL: Record<CertificateType, string> = {
  TC: 'Transfer certificate', Provisional: 'Provisional certificate', Character: 'Character certificate', Bonafide: 'Bonafide certificate', Event: 'Event certificate', Merit: 'Merit certificate',
}
/** Made from a student's record. Merit certificates are made from the list of merit students. */
export const SINGLE_TYPES = CERTIFICATE_TYPES.filter((type) => type !== 'Merit')

/** Everything printed on a certificate, saved with it. */
export interface CertificateDetails {
  name: string
  admission_no: string
  class_name: string
  guardian: string | null
  dob: string | null
  /** The school year's name. */
  year: string | null
  studying: boolean
  fields: Record<string, string>
}

export interface CertificateField {
  key: string
  label: string
  kind?: 'date'
  required?: boolean
  suggestions?: string[]
}

export const AWARDS = ['first place', 'second place', 'third place', 'taking part']
const PURPOSES = ['opening a bank account', 'a scholarship', 'a passport', 'a bus or rail pass', 'an Aadhaar update']

/** What the office fills in for each kind. The rest comes from the student's record. */
export const CERTIFICATE_FIELDS: Record<CertificateType, CertificateField[]> = {
  TC: [
    { key: 'mother', label: 'Mother’s name' },
    { key: 'father', label: 'Father’s or guardian’s name' },
    { key: 'nationality', label: 'Nationality' },
    { key: 'category', label: 'Whether SC, ST or OBC' },
    { key: 'admitted', label: 'Date of first admission to this school', kind: 'date' },
    { key: 'admitted_class', label: 'Class at first admission' },
    { key: 'last_class', label: 'Class last studied', required: true },
    { key: 'exam', label: 'Last examination taken, with the result' },
    { key: 'subjects', label: 'Subjects studied' },
    { key: 'promotion', label: 'Whether qualified for promotion, and to which class' },
    { key: 'dues', label: 'School dues' },
    { key: 'working_days', label: 'Working days in the school year' },
    { key: 'present_days', label: 'Days present' },
    { key: 'conduct', label: 'General conduct', required: true, suggestions: ['Good', 'Very good', 'Excellent', 'Satisfactory'] },
    { key: 'applied', label: 'Date of application for the certificate', kind: 'date', required: true },
    { key: 'left', label: 'Date of leaving the school', kind: 'date', required: true },
    { key: 'reason', label: 'Reason for leaving', required: true, suggestions: ['Parent’s request', 'Family moving to another place', 'Completed the last class here'] },
    { key: 'remarks', label: 'Other remarks' },
  ],
  Bonafide: [{ key: 'purpose', label: 'Needed for', required: true, suggestions: PURPOSES }],
  Provisional: [
    { key: 'exam', label: 'Examination passed', required: true, suggestions: ['All India Secondary School Examination', 'High School Leaving Certificate Examination', 'Higher Secondary Examination'] },
    { key: 'held', label: 'Month and year of the examination' },
    { key: 'roll', label: 'Roll number in the examination' },
    { key: 'result', label: 'Result', suggestions: ['first division', 'second division', 'third division', 'distinction'] },
  ],
  Event: [
    { key: 'event', label: 'Event', required: true, suggestions: ['the inter-class quiz', 'the annual sports day', 'the drawing competition', 'the debate competition'] },
    { key: 'award', label: 'For', required: true, suggestions: AWARDS },
    { key: 'event_date', label: 'Date of the event', kind: 'date' },
  ],
  // Filled in from the year report.
  Merit: [],
  Character: [
    { key: 'conduct', label: 'Character and conduct', required: true, suggestions: ['good', 'very good', 'excellent'] },
    { key: 'purpose', label: 'Needed for', suggestions: ['admission to another school', 'a job application'] },
  ],
}

export const MAX_FIELD = 200

/** Checks what was typed. Empty optional fields are left out, and print as a blank line to fill in by hand. */
export function checkFields(type: CertificateType, read: (key: string) => string): { error: string } | { fields: Record<string, string> } {
  const fields: Record<string, string> = {}
  for (const { key, label, kind, required } of CERTIFICATE_FIELDS[type]) {
    const value = read(key)
    if (!value) {
      if (required) return { error: `Fill in “${label}”.` }
      continue
    }
    if (value.length > MAX_FIELD) return { error: `Shorten “${label}” to ${MAX_FIELD} characters.` }
    if (kind === 'date' && !isDate(value)) return { error: `Check the date in “${label}”.` }
    fields[key] = value
  }
  if (fields.admitted && fields.left && fields.admitted > fields.left) return { error: 'The date of leaving is before the date of admission.' }
  return { fields }
}

const DAYS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth',
  'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth', 'twenty-fifth', 'twenty-sixth', 'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth', 'thirty-first']

/** "fourth May two thousand nineteen", which a transfer certificate needs beside the date of birth. */
export function dateInWords(date: string): string {
  const month = formatDate(date).split(' ')[1]
  return `${DAYS[Number(date.slice(8, 10)) - 1]} ${month} ${numberInWords(Number(date.slice(0, 4)))}`
}

/** The numbered lines of a transfer certificate. */
export function transferLines(details: CertificateDetails): { label: string; value: string }[] {
  return [
    { label: 'Name of the student', value: details.name },
    { label: 'Admission number', value: details.admission_no },
    { label: 'Date of birth in the school’s records', value: details.dob ? `${formatDate(details.dob)} (${dateInWords(details.dob)})` : '' },
    ...CERTIFICATE_FIELDS.TC.map(({ key, label, kind }) => ({ label, value: kind === 'date' && details.fields[key] ? formatDate(details.fields[key]) : (details.fields[key] ?? '') })),
  ]
}

/** 1 as "first", up to 31. */
export const ordinal = (n: number) => DAYS[n - 1] ?? String(n)
