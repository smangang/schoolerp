import { getYear } from '@/app/fees/data'
import { isUuid } from '@/lib/admission-form'
import { pdfResponse, readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import { MAX_CARDS } from '../limits'
import { CardsPdf, type Card } from './cards-pdf'

const PHOTOS_AT_ONCE = 6

/** Cards for ?student=<id>, which can be repeated. The middleware lets only the office in. */
export async function GET(request: Request) {
  const ids = [...new Set(new URL(request.url).searchParams.getAll('student'))].filter((id) => isUuid(id)).slice(0, MAX_CARDS)
  if (!ids.length) return new Response('Tick at least one student, then print again.', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  const [{ data, error }, school, year] = await Promise.all([
    (await createClient()).from('students')
      .select('full_name, admission_no, dob, blood_group, guardian_name, guardian_phone, address, photo_path, classes(name), sections(section_name)')
      .in('id', ids).eq('status', 'Active').order('roll_no').order('full_name').returns<Omit<Card, 'photo'>[]>(),
    getSiteInfo(), getYear(),
  ])
  if (error) throw new Error(`Reading students failed: ${error.message}`)
  if (!data.length) return new Response('Not found', { status: 404 })
  const cards: Card[] = []
  for (let i = 0; i < data.length; i += PHOTOS_AT_ONCE) {
    cards.push(...await Promise.all(data.slice(i, i + PHOTOS_AT_ONCE).map(async (row) => ({ ...row, photo: await readImage('students', row.photo_path) }))))
  }
  const logo = await readImage('school-assets', school.school_logo_path)
  return pdfResponse(<CardsPdf cards={cards} school={school} logo={logo} validUntil={year?.end_date ?? null} />, 'ID-cards')
}
