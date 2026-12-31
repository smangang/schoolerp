import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isUuid } from '@/lib/admission-form'
import type { CmsItem } from '@/lib/cms'
import { createClient } from '@/lib/supabase/server'
import { ContentForm } from '../content-form'

export const metadata: Metadata = { title: 'Edit website' }

export default async function EditContentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const { data } = await (await createClient()).from('cms_content').select('*').eq('id', id).maybeSingle<CmsItem>()
  if (!data) notFound()
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-6 text-3xl font-bold break-words">{data.title}</h1>
      <ContentForm type={data.type} item={data} />
    </main>
  )
}
