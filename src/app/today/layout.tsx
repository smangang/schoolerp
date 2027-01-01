import { StaffShell } from '@/components/staff-shell'

export default function TodayLayout({ children }: { children: React.ReactNode }) {
  // The super admin's page itself lists the waiting leave and lessons.
  return <StaffShell roles={['super_admin', 'accountant', 'hr', 'teacher']} notices={false}>{children}</StaffShell>
}
