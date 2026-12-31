import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, formatDateTime } from '@/lib/dates'
import { expenseNo, PAID_BY_LABEL } from '@/lib/expenses'
import { money } from '@/lib/fees'
import { fileLabels } from '@/lib/homework'
import { getSession } from '@/lib/session'
import { canChange, getExpense } from '../data'
import { RemoveExpense } from './remove-expense'

export const metadata: Metadata = { title: 'Expense' }

export default async function ExpensePage({ params }: { params: Promise<{ no: string }> }) {
  const [expense, session] = await Promise.all([getExpense((await params).no), getSession()])
  if (!expense) notFound()
  const no = expense.expense_no
  const bills = fileLabels(expense.bill_paths)
  const rows: [string, React.ReactNode][] = [
    ['Paid to', expense.paid_to],
    ['For', expense.category],
    ['Paid on', formatDate(expense.spent_on)],
    ['Paid by', <>{PAID_BY_LABEL[expense.paid_by]}{expense.reference && <span className="text-muted-foreground"> {expense.reference}</span>}</>],
    ...(expense.note ? [['Note', <span key="note" className="whitespace-pre-line">{expense.note}</span>] as [string, React.ReactNode]] : []),
    ['Bill', bills.length ? <span key="bills" className="flex flex-wrap gap-x-4">{bills.map(({ name, label }) => <a key={name} href={`/fees/expenses/${no}/files/${name}`} target="_blank" className="text-primary underline underline-offset-4">{label}</a>)}</span> : 'None attached'],
  ]
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/fees/expenses" className="text-primary underline underline-offset-4">Expenses</Link>
      <h1 className="mt-3 mb-1 text-3xl font-bold">Expense {expenseNo(no)}</h1>
      <p className="mb-6 text-muted-foreground">
        Entered by {expense.enterer?.full_name}, {formatDateTime(expense.created_at)}
        {expense.changed_at && <><br />Last changed by {expense.changer?.full_name}, {formatDateTime(expense.changed_at)}</>}
      </p>
      {expense.removed_at && <p className="mb-6 max-w-xl border-l-4 border-closed bg-card px-4 py-3"><strong className="text-destructive">Removed</strong> by {expense.remover?.full_name}, {formatDateTime(expense.removed_at)}: {expense.remove_reason}</p>}
      <dl className="max-w-xl divide-y rounded-lg border bg-card">
        <div className="flex justify-between gap-4 px-4 py-3 text-xl font-bold"><dt>Amount</dt><dd>{expense.removed_at ? <s>{money(expense.amount)}</s> : money(expense.amount)}</dd></div>
        {rows.map(([name, value]) => <div key={name} className="grid grid-cols-[6rem_1fr] gap-4 px-4 py-2.5"><dt className="text-muted-foreground">{name}</dt><dd className="min-w-0 break-words">{value}</dd></div>)}
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/fees/expenses/new" className={buttonVariants()}>Add another expense</Link>
        {canChange(expense, session) && <Link href={`/fees/expenses/${no}/change`} className={buttonVariants({ variant: 'outline' })}>Change</Link>}
      </div>
      {session?.role === 'super_admin' && !expense.removed_at && <RemoveExpense no={no} />}
    </main>
  )
}
