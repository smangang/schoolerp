'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Field } from '@/components/field'
import { Button, buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { TEMPLATE } from '@/lib/student-import'
import { importStudents, type ImportSummary } from '../actions'

const people = (count: number) => (count === 1 ? '1 student' : `${count} students`)

export function ImportForm() {
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ImportSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function send(chosen: File, save: boolean) {
    setError(null)
    startTransition(async () => {
      try {
        const form = new FormData()
        form.set('file', chosen)
        const next = await importStudents(form, save)
        startTransition(() => {
          setResult(next.error ? null : next)
          setError(next.error ?? null)
        })
      } catch {
        setError(save
          ? 'The school server did not answer. Look at the student list to see whether they were added before trying again.'
          : 'The file could not be read. If you changed it after choosing it, choose it again.')
      }
    })
  }

  if (result?.imported) {
    return (
      <div role="status" className="space-y-4 border-l-4 border-open bg-card px-5 py-4">
        <p className="text-xl font-bold">{people(result.ready)} added</p>
        <Link href="/admin/students" className={buttonVariants()}>See all students</Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <p><a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="students-template.csv" className="font-semibold text-primary underline underline-offset-4">Download a template</a></p>
      <Field id="file" label="CSV file">
        <input id="file" type="file" accept=".csv,text/csv,.txt,.xlsx,.xls" disabled={pending} className="block w-full rounded-md border border-input bg-card p-2 file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-muted file:px-3 file:font-semibold"
          // Lets the same file be chosen again after it was corrected.
          onClick={(event) => { event.currentTarget.value = '' }}
          onChange={(event) => {
            const chosen = event.target.files?.[0] ?? null
            setFile(chosen)
            setResult(null)
            if (chosen) send(chosen, false)
          }} />
      </Field>
      {pending && <p role="status" className="text-muted-foreground">{result ? 'Adding students…' : 'Checking the file…'}</p>}
      {error && <p role="alert" className="border-l-4 border-closed bg-card px-4 py-3 text-destructive">{error}</p>}
      {result && (
        <section aria-label="Result of the check" className="space-y-5">
          {result.problemCount > 0 ? (
            <div role="alert" className="border-l-4 border-closed bg-card px-5 py-4">
              <p className="text-xl font-bold">{result.problemCount === 1 ? '1 thing to correct' : `${result.problemCount} things to correct`}</p>
              <p className="mb-3">Correct these in Excel, save the file as CSV again and choose it here. Nothing has been added.</p>
              <ul className="space-y-1">
                {result.problems.map(({ line, name, text }, i) => <li key={i}><span className="font-semibold">Row {line}{name && `, ${name}`}:</span> {text}</li>)}
              </ul>
              {result.problemCount > result.problems.length && <p className="mt-2">Only the first {result.problems.length} are listed.</p>}
            </div>
          ) : (
            <p role="status" className="text-xl font-bold">{result.ready ? `${people(result.ready)} ready to add` : 'There is nobody new in this file'}</p>
          )}
          {result.skipped > 0 && <p>{people(result.skipped)} with an admission number already in the portal will be left as they are.</p>}
          {result.ignored.length > 0 && <p>These columns are not used: {result.ignored.join(', ')}.</p>}
          {result.problemCount === 0 && result.ready > 0 && (
            <>
              <p>{result.classes.map(({ name, count }) => `${name}: ${count}`).join(', ')}</p>
              <div className="overflow-x-auto rounded-lg border bg-card">
                <table className="w-full text-left">
                  <caption className="px-4 pt-3 text-left text-muted-foreground">Check that the first rows look right, especially the dates.</caption>
                  <thead><tr>{['Admission no', 'Name', 'Class', 'Date of birth', 'Phone'].map((head) => <th key={head} scope="col" className="px-4 py-2 whitespace-nowrap">{head}</th>)}</tr></thead>
                  <tbody>
                    {result.sample.map((row) => (
                      <tr key={row.admission_no} className="border-t">
                        <td className="px-4 py-2">{row.admission_no}</td><td className="px-4 py-2">{row.full_name}</td><td className="px-4 py-2 whitespace-nowrap">{row.place}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{row.dob && formatDate(row.dob)}</td><td className="px-4 py-2 whitespace-nowrap">{row.guardian_phone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button disabled={pending} onClick={() => file && send(file, true)}>Add {people(result.ready)}</Button>
            </>
          )}
        </section>
      )}
    </div>
  )
}
