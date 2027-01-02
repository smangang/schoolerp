import 'server-only'
import { readable, toHex, toLch } from '@/lib/colors'
import { pdfResponse, readImage, readPhotos } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { createServiceClient } from '@/lib/supabase/server'
import { getSchoolColors } from '@/lib/theme-data'
import type { YearResults, YearSettings } from '@/lib/year-report'
import { YearPdf } from './year-pdf'

/** The cards of these students as a PDF. Call it only after the database has let the person read their results. */
export async function yearCards({ year, section, settings: { published_at, signature }, results, name }: {
  year: string; section: string; settings: Pick<YearSettings, 'published_at' | 'signature'>; results: YearResults; name: string
}) {
  const [school, { palette }] = await Promise.all([getSiteInfo(), getSchoolColors()])
  const [logo, students, picture] = await Promise.all([
    readImage('school-assets', school.school_logo_path), readPhotos(results.students),
    // The store of signatures is closed to families and teachers, who get it only on the finished card.
    signature && readImage('signatures', signature.path, createServiceClient()),
  ])
  const main = readable(palette[0], ['#ffffff'], 5, 'darker'), { c, h } = toLch(main)
  return pdfResponse(<YearPdf year={year} section={section} published={published_at} school={school} logo={logo} colors={{ main, tint: toHex({ l: 0.95, c: Math.min(c, 0.022), h }) }}
    signature={picture ? { picture, name: signature!.name } : null} results={{ ...results, students }} />, name)
}
