import type { StaffRole } from '@/lib/staff-roles'

export const ROLES: Record<StaffRole, { label: string; hint: string }> = {
  teacher: { label: 'Teacher', hint: 'Marks attendance for their own classes. Homework and exam marks are being built.' },
  accountant: { label: 'Accountant', hint: 'Admissions, students, fees and certificates.' },
  super_admin: { label: 'Super admin', hint: 'Everything, including staff accounts and internet access.' },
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
