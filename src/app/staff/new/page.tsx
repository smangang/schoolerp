import type { Metadata } from 'next'
import Link from 'next/link'
import { ROLES } from '@/app/admin/staff/roles'
import { today } from '@/lib/dates'
import { getSession } from '@/lib/session'
import { getStaff } from '../data'
import { RecordForm } from '../record-form'

export const metadata: Metadata = { title: 'New staff record' }

export default async function NewRecordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ accounts }, { account }, session] = await Promise.all([getStaff(), searchParams, getSession()])
  const choices = accounts.filter(({ id }) => session?.role === 'super_admin' || id !== session?.id).map(({ id, name, role, phone }) => ({ id, name, label: ROLES[role].label, phone, teaching: role === 'teacher' }))
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/staff" className="text-primary underline underline-offset-4">Staff records</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold">New staff record</h1>
      <RecordForm accounts={choices} now={today()} chosen={choices.find(({ id }) => id === account)} />
    </main>
  )
}
