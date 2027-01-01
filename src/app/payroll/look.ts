import 'server-only'
import { readImage } from '@/lib/pdf'
import { getSiteInfo } from '@/lib/site'
import { makeTheme } from '@/lib/theme'
import { getSchoolColors } from '@/lib/theme-data'

/** The name, logo and colour of the school for its papers. */
export async function getLook() {
  const [school, { palette }] = await Promise.all([getSiteInfo(), getSchoolColors()])
  return { school, logo: await readImage('school-assets', school.school_logo_path), color: makeTheme(palette).light.primary }
}
