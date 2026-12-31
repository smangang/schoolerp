import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getYear } from '@/app/fees/data'
import { Photo } from '@/components/photo'
import { formatDate } from '@/lib/dates'
import { getSiteInfo } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import { className, getChild } from '../../data'
import { CardQr } from './card-qr'

export const metadata: Metadata = { title: 'ID card' }

interface Details { admission_no: string; roll_no: number | null; dob: string | null; blood_group: string | null; guardian_name: string | null; guardian_phone: string | null; address: string | null }

/** The same details as the printed card, to show on a phone. */
export default async function IdCardPage({ params }: { params: Promise<{ id: string }> }) {
  const child = await getChild((await params).id)
  if (child.status !== 'Active') notFound()
  const [{ data, error }, school, year] = await Promise.all([
    (await createClient()).from('students').select('admission_no, roll_no, dob, blood_group, guardian_name, guardian_phone, address').eq('id', child.id).single<Details>(),
    getSiteInfo(), getYear(),
  ])
  if (error) throw new Error(`Reading an ID card failed: ${error.message}`)
  const facts: [string, string | null][] = [
    ['Admission no.', data.admission_no], ['Roll no.', data.roll_no && String(data.roll_no)], ['Born', data.dob && formatDate(data.dob)], ['Blood group', data.blood_group],
    ['Child of', data.guardian_name], ['Phone', data.guardian_phone], ['Address', data.address],
  ].map(([label, value]) => [label as string, value || null])
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="mb-6 text-3xl font-bold">ID card</h1>
      <article aria-label={`ID card of ${child.full_name}`} className="max-w-md overflow-hidden rounded-2xl border-2 border-primary bg-card">
        <div className="flex items-center gap-3 bg-primary px-5 py-4 text-primary-foreground">
          {school.school_logo_path && <Photo path={school.school_logo_path} alt="" eager className="size-12 shrink-0 rounded-md bg-white object-contain p-1" />}
          <div className="min-w-0">
            <p className="text-xl leading-tight font-bold break-words [font-stretch:115%]">{school.school_name}</p>
            {school.contact_phone && <p>{school.contact_phone}</p>}
          </div>
        </div>
        <div className="flex gap-4 p-5 pb-0">
          {child.photo_path ? (
            // The path changes with every new photo, so the browser never shows an old one.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/family/${child.id}/photo?v=${encodeURIComponent(child.photo_path)}`} alt={child.full_name} className="aspect-[4/5] w-28 shrink-0 self-start rounded-md object-cover" />
          ) : <p className="grid aspect-[4/5] w-28 shrink-0 place-items-center self-start rounded-md border border-dashed border-input text-center text-muted-foreground">No photo yet</p>}
          <div className="min-w-0">
            <h2 className="text-2xl leading-tight font-bold break-words">{child.full_name}</h2>
            <p className="mt-1 text-lg font-semibold">{className(child)}</p>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-5 py-4">
          {facts.map(([label, value]) => value && <div key={label} className="contents"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 font-semibold break-words whitespace-pre-line">{value}</dd></div>)}
        </dl>
        <div className="flex items-end justify-between gap-4 px-5 pb-5">
          <p>{year && `Valid until ${formatDate(year.end_date)}`}</p>
          <CardQr text={data.admission_no} />
        </div>
      </article>
      <p className="mt-4 max-w-md text-muted-foreground">Something wrong? Ask the school office to correct it.</p>
    </main>
  )
}
