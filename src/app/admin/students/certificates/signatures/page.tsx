import type { Metadata } from 'next'
import Link from 'next/link'
import { DEFAULT_DESIGNS } from '@/lib/certificate-design'
import { signKey, signKeys, signTitle } from '@/lib/certificate-signatures'
import { CERTIFICATE_LABEL, CERTIFICATE_TYPES } from '@/lib/certificates'
import { getSession } from '@/lib/session'
import { getSiteInfo } from '@/lib/site'
import { getSignaturePictures, getSigning, getStoredDesigns } from '../data'
import { SignatureCard } from './signature-card'
import { SignedKinds } from './signed-kinds'

export const metadata: Metadata = { title: 'Signatures on certificates' }

export default async function SignaturesPage() {
  const [session, designs, { signatures, kinds }, school] = await Promise.all([getSession(), getStoredDesigns(), getSigning(), getSiteInfo()])
  const pictures = await getSignaturePictures(signatures), admin = session?.role === 'super_admin'
  const signs = CERTIFICATE_TYPES.map((type) => ({ type, signs: (designs[type] ?? DEFAULT_DESIGNS[type]).signs }))
  const used = signKeys(signs.map((one) => one.signs)), keys = [...used, ...Object.keys(signatures).filter((key) => !used.includes(key))]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/students/certificates" className="text-primary underline underline-offset-4">Certificates</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Signatures on certificates</h1>
      <p className="mb-8 max-w-2xl text-muted-foreground">The picture of a signature is printed above the name. Certificates already given do not change.</p>
      <div className="grid items-start gap-x-12 gap-y-10 md:grid-cols-[1fr_22rem]">
        <section aria-labelledby="people">
          <h2 id="people" className="mb-1 text-xl font-bold">Who signs</h2>
          <p className="mb-4 text-muted-foreground">{admin ? 'Sign on white paper and take a photo or scan it. The portal removes the paper. Class teachers sign by hand, because each class has its own.' : 'Only the super admin can add or change a signature.'}</p>
          <ul className="divide-y rounded-lg border bg-card">
            {keys.map((key) => <li key={key} className="p-4"><SignatureCard title={key} saved={pictures[key] ?? null} suggested={key === 'principal' ? (school.principal_name ?? '') : ''} editable={admin} /></li>)}
          </ul>
        </section>
        <section aria-labelledby="kinds">
          <h2 id="kinds" className="mb-1 text-xl font-bold">Print them on</h2>
          <p className="mb-4 text-muted-foreground">Counts for certificates made from now on.</p>
          <SignedKinds kinds={signs.map(({ type, signs }) => {
            const ready = [...new Set(signs.map(signKey))].filter((key) => signatures[key]).map(signTitle)
            return { type, label: CERTIFICATE_LABEL[type], on: kinds.includes(type), note: ready.length ? `Signed by: ${ready.join(', ')}` : 'None of those who sign it has a picture yet' }
          })} />
        </section>
      </div>
    </main>
  )
}
