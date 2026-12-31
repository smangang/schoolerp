import type { Metadata } from 'next'
import Link from 'next/link'
import { today } from '@/lib/dates'
import { getCategories } from '../data'
import { ExpenseForm } from '../expense-form'

export const metadata: Metadata = { title: 'Add an expense' }

export default async function NewExpensePage() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/fees/expenses" className="text-primary underline underline-offset-4">Expenses</Link>
      <h1 className="mt-3 mb-5 text-3xl font-bold">Add an expense</h1>
      <ExpenseForm categories={await getCategories()} now={today()} />
    </main>
  )
}
