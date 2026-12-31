import { StaffShell } from '@/components/staff-shell'

export default function ExamsLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'accountant', 'teacher']}>{children}</StaffShell>
}
