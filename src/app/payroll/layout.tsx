import { StaffShell } from '@/components/staff-shell'

export default function PayrollLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'hr']}>{children}</StaffShell>
}
