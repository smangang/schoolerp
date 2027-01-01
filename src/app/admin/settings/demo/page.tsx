import type { Metadata } from 'next'
import { formatDate } from '@/lib/dates'
import { getDemoState } from '@/lib/demo-data'
import { signInName } from '@/lib/sign-in'
import { DemoPanel } from './demo-panel'

export const metadata: Metadata = { title: 'Demo data' }

export default async function DemoPage() {
  const { loaded_at, guests, accounts } = await getDemoState()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Demo data</h1>
      <p className="mt-2 mb-6 text-muted-foreground">Invented students, teachers and records, for trying out every screen. They stay apart from your own, in classes named Demo Class.</p>
      <DemoPanel since={loaded_at && formatDate(loaded_at)} guests={guests} accounts={accounts.map(({ email, ...account }) => ({ ...account, signIn: signInName(email) }))} />
    </main>
  )
}
