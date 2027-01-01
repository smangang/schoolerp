import { StaffShell } from '@/components/staff-shell'

export default function HolidaysLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'accountant', 'hr', 'teacher']}>{children}</StaffShell>
}
