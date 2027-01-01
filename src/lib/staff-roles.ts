export const STAFF_ROLES = ['teacher', 'accountant', 'hr', 'super_admin'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]
export const isStaffRole = (value: string): value is StaffRole => (STAFF_ROLES as readonly string[]).includes(value)
