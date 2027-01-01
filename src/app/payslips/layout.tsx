import { StaffShell } from '@/components/staff-shell'

export default function PayslipsLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'accountant', 'hr', 'teacher']}>{children}</StaffShell>
}
