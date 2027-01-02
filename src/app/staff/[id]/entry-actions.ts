'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { checkFiles } from '@/lib/homework'
import { hrClient } from '@/lib/payroll-client'
import { checkDocument, checkEducation, checkJob } from '@/lib/staff-details'
import { chosenFiles, removeFiles, storeFiles } from '@/lib/store-files'
import type { ActionOutcome } from '@/lib/use-action'

const TABLES = ['staff_education', 'staff_jobs', 'staff_documents'] as const
export type EntryTable = (typeof TABLES)[number]
type Hr = NonNullable<Awaited<ReturnType<typeof hrClient>>>

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const GONE = { error: 'This entry is no longer there. Reload the page.' }

/** Adds or changes one entry. An id that is there already comes from a second send of the same form. */
async function keep(hr: Hr, table: EntryTable, employee: string, id: string, isNew: boolean, value: object): Promise<ActionOutcome> {
  const { data, error } = isNew
    ? await hr.supabase.from(table).insert({ id, employee_id: employee, ...value }).select('id')
    : await hr.supabase.from(table).update(value).eq('id', id).eq('employee_id', employee).select('id')
  if (error && !(isNew && error.code === '23505')) {
    console.error(`Saving in ${table} failed:`, error.message)
    return REFUSED
  }
  if (!error && !data.length) return GONE
  revalidatePath(`/staff/${employee}`)
  return { done: 'Saved' }
}

const open = async (employee: string, id: string) => (isUuid(employee) && isUuid(id) ? hrClient() : null)

export async function saveEducation(employee: string, id: string, isNew: boolean, form: FormData): Promise<ActionOutcome> {
  const hr = await open(employee, id), checked = checkEducation(form)
  if (!hr) return REFUSED
  return 'error' in checked ? checked : keep(hr, 'staff_education', employee, id, isNew, checked.value)
}

export async function saveJob(employee: string, id: string, isNew: boolean, form: FormData): Promise<ActionOutcome> {
  const hr = await open(employee, id), checked = checkJob(form)
  if (!hr) return REFUSED
  return 'error' in checked ? checked : keep(hr, 'staff_jobs', employee, id, isNew, checked.value)
}

export async function saveDocument(employee: string, id: string, isNew: boolean, form: FormData): Promise<ActionOutcome> {
  const hr = await open(employee, id), checked = checkDocument(form)
  if (!hr) return REFUSED
  if ('error' in checked) return checked
  const before = isNew ? [] : await pathsOf(hr, employee, id)
  if (!before) return GONE
  const wanted = form.getAll('keep'), kept = before.filter((path) => wanted.includes(path.split('/').pop()!)), files = chosenFiles(form)
  const problem = files.length + kept.length ? checkFiles(files, kept.length) : 'Attach at least one photo or PDF.'
  if (problem) return { error: problem }
  const stored = await storeFiles(hr.supabase, 'staff', employee, files)
  if ('error' in stored) return stored
  const result = await keep(hr, 'staff_documents', employee, id, isNew, { ...checked.value, file_paths: [...kept, ...stored.paths] })
  // The database keeps every file that a document names, so this clears only what nothing uses:
  // the files taken out, or the new ones when saving failed or was a second send.
  await removeFiles(hr.supabase, 'staff', [...before, ...stored.paths])
  return result
}

async function pathsOf(hr: Hr, employee: string, id: string): Promise<string[] | null> {
  const { data } = await hr.supabase.from('staff_documents').select('file_paths').eq('id', id).eq('employee_id', employee).maybeSingle<{ file_paths: string[] }>()
  return data?.file_paths ?? null
}

export async function removeEntry(employee: string, table: EntryTable, id: string): Promise<ActionOutcome> {
  const hr = await open(employee, id)
  if (!hr || !TABLES.includes(table)) return REFUSED
  const files = table === 'staff_documents' ? await pathsOf(hr, employee, id) : null
  const { data, error } = await hr.supabase.from(table).delete().eq('id', id).eq('employee_id', employee).select('id')
  if (error) {
    console.error(`Removing from ${table} failed:`, error.message)
    return REFUSED
  }
  if (!data.length) return GONE
  await removeFiles(hr.supabase, 'staff', files ?? [])
  revalidatePath(`/staff/${employee}`)
  return { done: 'Removed' }
}
