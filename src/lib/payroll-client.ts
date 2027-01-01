import 'server-only'
import { getSession } from './session'
import { createClient } from './supabase/server'
import type { ActionOutcome } from './use-action'

/** The database as HR or the super admin sees it, or null for anyone else. */
export async function hrClient() {
  const session = await getSession()
  if (!session || session.mustChangePassword || (session.role !== 'super_admin' && session.role !== 'hr')) return null
  return { supabase: await createClient(), id: session.id, role: session.role }
}

const REASONS: Record<string, string> = {
  PY002: 'This is your own record. Only the super admin changes it.',
  PY003: 'The payroll of this month is approved already. Choose a later month.',
  PY004: 'Finish the month that is open first. Months follow one after the other.',
  PY005: 'This month has moved on in the meantime. Reload the page.',
  PY006: 'Nobody is on this payroll. Add staff records with a salary first.',
  PY007: 'For at least one person more is held back than earned. Correct that first.',
  PY008: 'The figures have changed since you opened this page. Reload it and check them again.',
  PY009: 'Salaries of this month are paid, or a later month has begun. Undo that first.',
  PY010: 'Some of these people are paid already. Reload the page.',
  P0002: 'This is no longer there. Reload the page.',
}
export function payrollProblem(error: { code?: string; message: string }): ActionOutcome {
  if (error.code && REASONS[error.code]) return { error: REASONS[error.code] }
  console.error('A payroll change failed:', error.message)
  return { error: 'The change was not saved. Sign in again and retry.' }
}
