import type { StaffRole } from '@/lib/staff-roles'

export const ROLES: Record<StaffRole, { label: string; hint: string }> = {
  teacher: { label: 'Teacher', hint: 'Attendance, homework and marks for their own classes. These screens are being built.' },
  accountant: { label: 'Accountant', hint: 'Admissions now. Fees and certificates when those screens are built.' },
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
