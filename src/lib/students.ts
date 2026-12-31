import { isDate, today } from './dates.ts'

export const STUDENT_STATUSES = ['Active', 'Alumni', 'TC_Issued'] as const
export type StudentStatus = (typeof STUDENT_STATUSES)[number]
export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = { Active: 'Studying here', Alumni: 'Passed out', TC_Issued: 'Left with TC' }
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export const GENDER_OPTIONS = ['Male', 'Female', 'Other'] as const

export interface ClassOption {
  id: string
  name: string
  sections: { id: string; section_name: string; capacity: number | null; students: number }[]
}

export interface StudentInput {
  full_name: string
  admission_no: string
  class_id: string
  section_id: string | null
  roll_no: number | null
  dob: string | null
  gender: string | null
  blood_group: string | null
  guardian_name: string | null
  guardian_phone: string | null
  guardian_email: string | null
  address: string | null
}
/** The details as typed, before the class is looked up. */
export type StudentText = Record<Exclude<keyof StudentInput, 'class_id' | 'section_id'>, string>

/** Checks shared by the form and the import. Returns every problem, so an import can list them all. */
export function checkStudent(text: StudentText, now = new Date()): { problems: string[]; value: Omit<StudentInput, 'class_id' | 'section_id'> } {
  const problems: string[] = []
  const expect = (fine: boolean, problem: string) => { if (!fine) problems.push(problem) }
  expect(text.full_name.length > 0 && text.full_name.length <= 200, 'Enter the student’s full name.')
  expect(text.admission_no.length > 0 && text.admission_no.length <= 40, 'Enter an admission number, up to 40 characters.')
  expect(!text.roll_no || (/^\d{1,4}$/.test(text.roll_no) && Number(text.roll_no) > 0), 'The roll number must be a whole number from 1 to 9999.')
  expect(!text.dob || (isDate(text.dob) && text.dob <= today(now) && text.dob >= '1950-01-01'), 'Check the date of birth.')
  expect(!text.gender || (GENDER_OPTIONS as readonly string[]).includes(text.gender), 'Gender must be Male, Female or Other.')
  expect(!text.blood_group || (BLOOD_GROUPS as readonly string[]).includes(text.blood_group), 'The blood group must be one such as A+ or O-.')
  expect(text.guardian_name.length <= 200, 'Shorten the parent or guardian’s name.')
  expect(!text.guardian_phone || (/^[0-9+() -]{6,20}$/.test(text.guardian_phone) && text.guardian_phone.replace(/\D/g, '').length >= 6), 'Check the phone number.')
  expect(!text.guardian_email || (text.guardian_email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.guardian_email)), 'Check the email address.')
  expect(text.address.length <= 500, 'Shorten the address to 500 characters.')
  return {
    problems,
    value: {
      full_name: text.full_name,
      admission_no: text.admission_no,
      roll_no: text.roll_no ? Number(text.roll_no) : null,
      dob: text.dob || null,
      gender: text.gender || null,
      blood_group: text.blood_group || null,
      guardian_name: text.guardian_name || null,
      guardian_phone: text.guardian_phone || null,
      guardian_email: text.guardian_email || null,
      address: text.address || null,
    },
  }
}

/** The number after this one: 1042 gives 1043, and SCH/2026/009 gives SCH/2026/010. */
export function nextNumber(last: string): string | null {
  const match = last.match(/^(.*?)(\d{1,15})$/)
  return match && match[1] + String(Number(match[2]) + 1).padStart(match[2].length, '0')
}
