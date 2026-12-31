import { redirect } from 'next/navigation'
import { getChildren } from './data'

export default async function FamilyPage() {
  const [first] = await getChildren()
  if (first) redirect(`/family/${first.id}`)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="mb-3 text-3xl font-bold">No child is linked to your account</h1>
      <p>Ask the school office to add your child.</p>
    </main>
  )
}
