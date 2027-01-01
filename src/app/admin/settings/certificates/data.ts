import 'server-only'
import { getCertificateColors } from '@/app/admin/students/certificates/data'
import type { PreviewSchool } from '@/components/certificate-preview'
import { assetUrl } from '@/lib/cms'
import { getSiteInfo } from '@/lib/site'

export async function getPreviewSchool(): Promise<PreviewSchool> {
  const [site, colors] = await Promise.all([getSiteInfo(), getCertificateColors()])
  return {
    name: site.school_name, address: [site.contact_address?.replace(/\s*\n\s*/g, ', '), site.contact_phone].filter(Boolean).join(', '),
    affiliation: site.affiliation, principal: site.principal_name, logo: site.school_logo_path && assetUrl(site.school_logo_path), colors,
  }
}
