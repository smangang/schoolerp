import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { StaffAccount } from '../roles'
import { EditStaff } from './edit-staff'

export const metadata: Metadata = { title: 'Staff member' }

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const { data } = await (await createClient()).rpc('staff_accounts').eq('id', id).maybeSingle<StaffAccount>()
  if (!data) notFound()
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/staff" className="text-primary underline underline-offset-4">All staff</Link>
      <h1 className="mt-3 mb-6 text-3xl font-bold break-words">{data.full_name}</h1>
      <EditStaff person={data} own={(await getSession())?.id === id} />
    </main>
  )
}
