import { StaffShell } from '@/components/staff-shell'

export default function TimetableLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'accountant', 'teacher']}>{children}</StaffShell>
}
