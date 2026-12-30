import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-3xl font-bold">This page does not exist</h1>
      <p className="mt-3">It may have been removed, or the address may be mistyped.</p>
      <p className="mt-6"><Link href="/" className="font-semibold text-primary underline underline-offset-4">Go to the home page</Link></p>
    </main>
  )
}
