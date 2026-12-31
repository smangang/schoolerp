import type { Metadata } from 'next'
import { today } from '@/lib/dates'
import { getSiteInfo } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import { AdmissionForm } from './admission-form'

export const metadata: Metadata = { title: 'Admissions' }

export default async function AdmissionsPage() {
  const site = await getSiteInfo()
  const { data: classes, error } = await (await createClient()).from('classes').select('id, name').order('sort_order').order('name')
  if (error) throw new Error(`Reading classes failed: ${error.message}`)
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-4xl font-bold">Apply for admission</h1>
      {site.admissions_open ? (
        <AdmissionForm classes={classes} phone={site.contact_phone} latestBirthDate={today()} />
      ) : (
        <p className="mt-4 text-lg">
          Admissions are closed right now. {site.contact_phone ? `For questions, call ${site.contact_phone}.` : 'For questions, contact the school office.'}
        </p>
      )}
    </div>
  )
}
