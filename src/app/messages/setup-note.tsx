import Link from 'next/link'

/** Why nothing can be sent from the portal, or not yet. */
export function SetupNote({ ready, online, admin }: { ready: boolean; online: boolean; admin: boolean }) {
  if (ready && online) return null
  return (
    <p className="mb-6 border-l-4 border-wait bg-card px-4 py-3">
      {ready ? 'Internet access is off. Notices wait up to 3 days for it.' : <>Sending from the portal needs WhatsApp access and a wording approved by Meta. {admin ? <><Link href="/attendance/messages" className="font-semibold text-primary underline underline-offset-4">Set up WhatsApp</Link>.</> : 'Ask the super admin to set this up.'} Until then, save a list as phone contacts.</>}
    </p>
  )
}
