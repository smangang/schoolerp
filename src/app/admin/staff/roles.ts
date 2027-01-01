import type { StaffRole } from '@/lib/staff-roles'

export const ROLES: Record<StaffRole, { label: string; hint: string }> = {
  teacher: { label: 'Teacher', hint: 'Attendance for their own classes, remarks on their students, and homework, quizzes and exam marks for their subjects.' },
  accountant: { label: 'Accountant', hint: 'Admissions, students, fees, certificates and report cards.' },
  hr: { label: 'HR', hint: 'Staff records, salaries and the monthly payroll. No students, fees or marks.' },
  super_admin: { label: 'Super admin', hint: 'Everything, including staff accounts, approving the payroll and internet access.' },
}

export interface StaffAccount {
  id: string
  full_name: string
  email: string
  phone: string | null
  role: StaffRole
  is_active: boolean
  must_change_password: boolean
  last_sign_in_at: string | null
}
