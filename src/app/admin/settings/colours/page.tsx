import type { Metadata } from 'next'
import { getSchoolName } from '@/lib/session'
import { getSchoolColors } from '@/lib/theme-data'
import { ColorForm } from './color-form'

export const metadata: Metadata = { title: 'Colours' }

export default async function ColoursPage() {
  const [{ scheme, custom }, school] = await Promise.all([getSchoolColors(), getSchoolName()])
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Colours</h1>
      <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">For the website and the portal, for everyone. Each person switches between light and dark with the moon or sun at the top of the page.</p>
      <ColorForm scheme={scheme} custom={custom} school={school} />
    </main>
  )
}
