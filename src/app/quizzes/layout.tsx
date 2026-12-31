import { StaffShell } from '@/components/staff-shell'

export default function QuizzesLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'teacher']}>{children}</StaffShell>
}
