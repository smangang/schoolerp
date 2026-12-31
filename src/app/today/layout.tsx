import { StaffShell } from '@/components/staff-shell'

export default function TodayLayout({ children }: { children: React.ReactNode }) {
  // The page itself lists the waiting leave and lessons.
  return <StaffShell roles={['super_admin']} notices={false}>{children}</StaffShell>
}
