import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { getSession } from '@/lib/session'
import { getMerit, getMeritYears } from './data'
import { MeritCount, MeritForm } from './merit-form'

export const metadata: Metadata = { title: 'Merit students' }

export default async function MeritPage({ searchParams }: { searchParams: Promise<{ year?: string | string[] }> }) {
  const [{ year: asked }, years, session] = await Promise.all([searchParams, getMeritYears(), getSession()])
  const year = years.find(({ id }) => id === asked) ?? years[0]
  const classes = year ? ((await getMerit(year.id))?.classes ?? []) : []
  return (
    <main className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6">
      <h1 className="text-3xl font-bold">Merit students</h1>
      <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">The first ranks of each class in the published year report. Students with equal marks share a rank.</p>
      {!year ? (
        <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Ranks come from the year report cards. Publish them under <Link href="/exams" className="text-primary underline underline-offset-4">Exams</Link>, and the merit students appear here.</p>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-end gap-x-10 gap-y-5">
            {years.length > 1 && (
              <form className="flex items-end gap-3">
                <div className="space-y-1.5"><label htmlFor="year" className="font-semibold">School year</label><Select id="year" name="year" key={year.id} defaultValue={year.id}>{years.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</Select></div>
                <Button variant="outline">Show</Button>
              </form>
            )}
            {session?.role === 'super_admin' ? <MeritCount key={`${year.id}${year.count}`} year={year.id} count={year.count} /> : <p>First {year.count} ranks of each class</p>}
          </div>
          {classes.length ? <MeritForm key={year.id} year={year.id} name={year.name} classes={classes} /> : <p className="rounded-lg border border-dashed border-input p-6 text-muted-foreground">Nobody has a rank in {year.name}. Only students who passed every subject get one.</p>}
        </>
      )}
    </main>
  )
}
