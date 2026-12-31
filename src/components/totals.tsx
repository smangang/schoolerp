import { money } from '@/lib/fees'

/** A short list of names with what each adds up to. */
export function Totals({ title, rows }: { title: string; rows: { name: string; total: number }[] }) {
  return (
    <section>
      <h2 className="mb-1 font-bold">{title}</h2>
      <dl>{rows.map(({ name, total }) => <div key={name} className="flex justify-between gap-4 border-t py-1.5"><dt className="min-w-0 break-words">{name}</dt><dd>{money(total)}</dd></div>)}</dl>
    </section>
  )
}
