import { StaffShell } from '@/components/staff-shell'

export default function AttendanceLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'accountant', 'teacher']}>{children}</StaffShell>
}
