import { StaffShell } from '@/components/staff-shell'

export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell roles={['super_admin', 'accountant']}>{children}</StaffShell>
}
