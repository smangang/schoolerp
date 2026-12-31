import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { isUuid } from '@/lib/admission-form'
import { getClassOptions } from '@/lib/class-options'
import { createClient } from '@/lib/supabase/server'
import { MAX_CARDS } from './limits'

export const metadata: Metadata = { title: 'ID cards' }

interface Row { id: string; full_name: string; admission_no: string; photo_path: string | null }

export default async function IdCardsPage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const { section: asked } = await searchParams
  const classes = (await getClassOptions()).map((option) => ({ ...option, sections: option.sections.filter(({ students }) => students) })).filter(({ sections }) => sections.length)
  const all = classes.flatMap(({ sections }) => sections)
  const section = typeof asked === 'string' && isUuid(asked) ? asked : all[0]?.id
  let rows: Row[] = []
  if (section) {
    const { data, error } = await (await createClient()).from('students').select('id, full_name, admission_no, photo_path').eq('section_id', section).eq('status', 'Active')
      .order('roll_no').order('full_name').limit(MAX_CARDS).returns<Row[]>()
    if (error) throw new Error(`Reading students failed: ${error.message}`)
    rows = data
  }
  const without = rows.filter(({ photo_path }) => !photo_path).length
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/admin/students" className="text-primary underline underline-offset-4">All students</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">ID cards</h1>
      <p className="mb-6 max-w-2xl text-muted-foreground">Ten cards print on each A4 page, the size of a bank card. In the print window choose “Actual size”, then cut along the lines.</p>
      {!section ? <p>Put students into sections first.</p> : (
        <>
          <form className="mb-6 flex flex-wrap items-center gap-3">
            <label htmlFor="section">Class</label>
            <Select key={section} id="section" name="section" defaultValue={section} className="w-56">
              {classes.flatMap(({ name, sections }) => sections.map(({ id, section_name }) => <option key={id} value={id}>{name} {section_name}</option>))}
            </Select>
            <Button variant="outline">Show</Button>
          </form>
          <form key={section} action="/admin/students/id-cards/pdf" target="_blank" className="max-w-2xl space-y-5">
            {without > 0 && <p className="text-wait">{without === 1 ? '1 student has no photo.' : `${without} students have no photo.`} Their cards leave a space to stick one on.</p>}
            <ul className="divide-y rounded-lg border bg-card">
              {rows.map((row) => (
                <li key={row.id}>
                  <label htmlFor={row.id} className="flex items-center gap-4 px-4 py-2.5 hover:bg-muted">
                    <input id={row.id} name="student" value={row.id} type="checkbox" defaultChecked className="size-5 shrink-0 accent-primary" />
                    <span className="min-w-0 grow break-words"><span className="font-semibold">{row.full_name}</span>, {row.admission_no}</span>
                    {!row.photo_path && <span className="text-wait">No photo</span>}
                  </label>
                </li>
              ))}
            </ul>
            <Button>Print ID cards</Button>
          </form>
        </>
      )}
    </main>
  )
}
