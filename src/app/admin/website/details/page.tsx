import type { Metadata } from 'next'
import { getSiteInfo } from '@/lib/site'
import { DetailsForm } from './details-form'

export const metadata: Metadata = { title: 'School details' }

export default async function DetailsPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <h1 className="pt-8 pb-6 text-3xl font-bold">School details</h1>
      <DetailsForm site={await getSiteInfo()} />
    </main>
  )
}
