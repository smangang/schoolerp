import type { Metadata } from 'next'
import Link from 'next/link'
import { getClassOptions } from '@/lib/class-options'
import { FREQUENCY_LABEL, money } from '@/lib/fees'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import { getFees, getYear } from '../data'
import { AddFee, ChangeFee, CopyFees } from './fee-forms'

export const metadata: Metadata = { title: 'Fee amounts' }

export default async function StructurePage() {
  const [session, year, classes] = await Promise.all([getSession(), getYear(), getClassOptions()])
  const admin = session?.role === 'super_admin'
  const fees = year ? await getFees(year.id) : []
  // The latest earlier year that has fees, to start this one from.
  const { data: before } = year && admin && !fees.length
    ? await (await createClient()).from('academic_years').select('id, name, fee_structures!inner(id)').lt('start_date', year.start_date).order('start_date', { ascending: false }).limit(1).maybeSingle()
    : { data: null }
  const priced = classes.filter(({ id }) => fees.some(({ class_id }) => class_id === id))
  const without = classes.filter((option) => !priced.includes(option))
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
      <Link href="/fees" className="text-primary underline underline-offset-4">Fees</Link>
      <h1 className="mt-3 mb-2 text-3xl font-bold">Fee amounts{year && ` for ${year.name}`}</h1>
      {!year ? (
        <p>{admin ? <>Set the current school year under <Link href="/admin/classes" className="text-primary underline underline-offset-4">Classes</Link> first.</> : 'The super admin has to set the current school year first.'}</p>
      ) : (
        <>
          <p className="mb-6 max-w-2xl text-muted-foreground">{admin ? 'What each class pays. A change applies to new bills and leaves bills already made as they are.' : 'What each class pays. Only the super admin can change it.'}</p>
          {before && <CopyFees from={before.id} name={before.name} />}
          {admin && <AddFee classes={classes.map(({ id, name }) => ({ id, name }))} />}
          {priced.map(({ id, name }) => (
            <section key={id} aria-label={name} className="mt-8">
              <h2 className="mb-2 text-xl font-bold">{name}</h2>
              <ul className="divide-y rounded-lg border bg-card">
                {fees.filter(({ class_id }) => class_id === id).map((fee) => {
                  const line = (
                    <span className="grid grow gap-x-6 sm:grid-cols-[1fr_8rem_1.4fr]">
                      <span className="font-semibold break-words">{fee.fee_head}</span>
                      <span>{money(fee.amount)}</span>
                      <span className="text-muted-foreground">{FREQUENCY_LABEL[fee.frequency]}, due by day {fee.due_day}{fee.optional && ', chosen students only'}</span>
                    </span>
                  )
                  return <li key={fee.id}>{admin ? <ChangeFee fee={fee}>{line}</ChangeFee> : <div className="flex px-4 py-3">{line}</div>}</li>
                })}
              </ul>
            </section>
          ))}
          {priced.length > 0 && without.length > 0 && <p className="mt-8 text-muted-foreground">No fees yet: {without.map(({ name }) => name).join(', ')}</p>}
          {!fees.length && !admin && <p>No fees have been set for this school year.</p>}
        </>
      )}
    </main>
  )
}
