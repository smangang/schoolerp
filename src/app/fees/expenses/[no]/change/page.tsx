import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { today } from '@/lib/dates'
import { expenseNo } from '@/lib/expenses'
import { getSession } from '@/lib/session'
import { canChange, getCategories, getExpense } from '../../data'
import { ExpenseForm } from '../../expense-form'

export const metadata: Metadata = { title: 'Change an expense' }

export default async function ChangeExpensePage({ params }: { params: Promise<{ no: string }> }) {
  const [expense, session, categories] = await Promise.all([getExpense((await params).no), getSession(), getCategories()])
  if (!expense) notFound()
  const { expense_no, spent_on, category, paid_to, amount, paid_by, reference, note, bill_paths } = expense
  if (!canChange(expense, session)) redirect(`/fees/expenses/${expense_no}`)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href={`/fees/expenses/${expense_no}`} className="text-primary underline underline-offset-4">Expense {expenseNo(expense_no)}</Link>
      <h1 className="mt-3 mb-5 text-3xl font-bold">Change expense {expenseNo(expense_no)}</h1>
      <ExpenseForm categories={categories} now={today()} saved={{ expense_no, spent_on, category, paid_to, amount, paid_by, reference, note, bill_paths }} />
    </main>
  )
}
