import type { Metadata } from 'next'
import Link from 'next/link'
import { getSettings } from '../data'
import { SettingsForm } from './settings-form'

export const metadata: Metadata = { title: 'PF and professional tax' }

export default async function PayrollSettingsPage() {
  const settings = await getSettings()
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/payroll" className="text-primary underline underline-offset-4">Payroll</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">PF and professional tax</h1>
      <p className="mb-6 text-muted-foreground">Ask the school’s accountant or tax adviser for the rates that apply to you, and check them every year. Approved months do not change.</p>
      <SettingsForm settings={settings} />
    </main>
  )
}
