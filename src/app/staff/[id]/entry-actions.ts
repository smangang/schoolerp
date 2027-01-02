'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { checkFiles } from '@/lib/homework'
import { hrClient } from '@/lib/payroll-client'
import { checkDocument, checkEducation, checkJob, PAPER_RULES, PAPERS, type PaperTable } from '@/lib/staff-details'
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

type Checked = { value: object } | { error: string }

/** Saves an entry with its files. Each slot is a list in the form, and `prefix` is put before the names of its files. */
async function saveWithFiles(table: EntryTable, employee: string, id: string, isNew: boolean, form: FormData, checked: Checked, slots: { field: string; prefix: string }[], needed: string): Promise<ActionOutcome> {
  const hr = await open(employee, id)
  if (!hr) return REFUSED
  if ('error' in checked) return checked
  const before = isNew ? [] : await pathsOf(hr, table, employee, id)
  if (!before) return GONE
  const wanted = form.getAll('keep'), kept = before.filter((path) => wanted.includes(path.split('/').pop()!))
  const chosen = slots.map((slot) => ({ ...slot, files: chosenFiles(form, slot.field) }))
  if (!kept.length && !chosen.some(({ files }) => files.length)) return { error: needed }
  for (const { prefix, files } of chosen) {
    const problem = checkFiles(files, kept.filter((path) => path.split('/').pop()!.startsWith(prefix)).length, PAPER_RULES.bytes)
    if (problem) return { error: problem }
  }
  const added: string[] = []
  for (const { prefix, files } of chosen) {
    const stored = await storeFiles(hr.supabase, 'staff', employee, files, { prefix, types: ['jpg', 'png', 'pdf'] })
    if ('error' in stored) {
      await removeFiles(hr.supabase, 'staff', added)
      return stored
    }
    added.push(...stored.paths)
  }
  const result = await keep(hr, table, employee, id, isNew, { ...checked.value, file_paths: [...kept, ...added] })
  // The database keeps every file that an entry names, so this clears only what nothing uses:
  // the files taken out, or the new ones when saving failed or was a second send.
  await removeFiles(hr.supabase, 'staff', [...before, ...added])
  return result
}

const slotsOf = (table: PaperTable) => Object.keys(PAPERS[table]).map((slot) => ({ field: slot, prefix: `${slot}-` }))

export async function saveEducation(employee: string, id: string, isNew: boolean, form: FormData): Promise<ActionOutcome> {
  return saveWithFiles('staff_education', employee, id, isNew, form, checkEducation(form), slotsOf('staff_education'), 'Attach the certificate or a marksheet.')
}

export async function saveJob(employee: string, id: string, isNew: boolean, form: FormData): Promise<ActionOutcome> {
  return saveWithFiles('staff_jobs', employee, id, isNew, form, checkJob(form), slotsOf('staff_jobs'), 'Attach the experience letter or a certificate.')
}

export async function saveDocument(employee: string, id: string, isNew: boolean, form: FormData): Promise<ActionOutcome> {
  return saveWithFiles('staff_documents', employee, id, isNew, form, checkDocument(form), [{ field: 'files', prefix: '' }], 'Attach at least one photo or PDF.')
}

async function pathsOf(hr: Hr, table: EntryTable, employee: string, id: string): Promise<string[] | null> {
  const { data } = await hr.supabase.from(table).select('file_paths').eq('id', id).eq('employee_id', employee).maybeSingle<{ file_paths: string[] }>()
  return data?.file_paths ?? null
}

export async function removeEntry(employee: string, table: EntryTable, id: string): Promise<ActionOutcome> {
  const hr = await open(employee, id)
  if (!hr || !TABLES.includes(table)) return REFUSED
  const files = await pathsOf(hr, table, employee, id)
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
