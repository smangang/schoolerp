import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CMS_TYPES } from '@/lib/cms'
import { ContentForm } from '../content-form'
import { TYPE_LABELS } from '../labels'

export const metadata: Metadata = { title: 'Add to website' }

export default async function NewContentPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const requested = (await searchParams).type
  const type = CMS_TYPES.find((known) => known === requested)
  if (!type) notFound()
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-6 text-3xl font-bold">{TYPE_LABELS[type].add}</h1>
      <ContentForm type={type} />
    </main>
  )
}
