'use client'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { MOST_LINES, type PayrollSettings } from '@/lib/payroll'
import { useAction } from '@/lib/use-action'
import { saveSettings } from '../actions'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function SettingsForm({ settings }: { settings: PayrollSettings }) {
  const { message, pending, run } = useAction()
  const [extra, setExtra] = useState(String(settings.pt_extra_month ?? ''))
  const [slabs, setSlabs] = useState(() => (settings.pt_slabs.length ? settings.pt_slabs : [{ from: '', tax: '', extra: '' }]).map((slab, key) => ({ key, from: String(slab.from), tax: String(slab.tax), extra: String(slab.extra ?? '') })))
  return (
    <form className="space-y-8" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => saveSettings(data))
    }}>
      <section aria-labelledby="pf" className="space-y-5 rounded-lg border bg-card p-5">
        <div><h2 id="pf" className="text-xl font-bold">Provident Fund</h2><p className="text-muted-foreground">Worked out on basic and dearness allowance, for everyone whose staff record says so.</p></div>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="pf_rate" label="Share of the person (%)"><Input id="pf_rate" name="pf_rate" inputMode="decimal" defaultValue={settings.pf_rate} maxLength={6} required /></Field>
          <Field id="pf_employer_rate" label="Share of the school (%)"><Input id="pf_employer_rate" name="pf_employer_rate" inputMode="decimal" defaultValue={settings.pf_employer_rate} maxLength={6} required /></Field>
          <Field id="pf_limit" label="Up to a salary of (₹)" optional><Input id="pf_limit" name="pf_limit" inputMode="numeric" defaultValue={settings.pf_limit ?? ''} maxLength={12} aria-describedby="limit-note" /></Field>
        </div>
        <p id="limit-note" className="text-muted-foreground">With a limit, no PF is held back on the part above it. Leave it empty for PF on the full amount.</p>
      </section>
      <section aria-labelledby="pt" className="space-y-5 rounded-lg border bg-card p-5">
        <div><h2 id="pt" className="text-xl font-bold">Professional tax</h2><p className="text-muted-foreground">Every state has its own slabs, and some have none. Copy the monthly amounts from your state’s table. The tax follows from what is earned in the month.</p></div>
        <Field id="pt_extra_month" label="Month with another amount" hint="Some states collect the rest of the year in one month." optional>
          <Select id="pt_extra_month" name="pt_extra_month" value={extra} onChange={(event) => setExtra(event.target.value)} aria-describedby="pt_extra_month-hint" className="sm:w-60"><option value="">None</option>{MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</Select>
        </Field>
        <div className="space-y-2">
          {slabs.map((slab, i) => (
            <div key={slab.key} className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1">Earned from (₹)<Input name="slab_from" defaultValue={slab.from} inputMode="numeric" maxLength={12} className="w-36" /></label>
              <label className="grid gap-1">Tax a month (₹)<Input name="slab_tax" defaultValue={slab.tax} inputMode="numeric" maxLength={8} className="w-36" /></label>
              {extra && <label className="grid gap-1">In {MONTHS[Number(extra) - 1]} (₹)<Input name="slab_extra" defaultValue={slab.extra} inputMode="numeric" maxLength={8} className="w-36" /></label>}
              <Button type="button" variant="ghost" aria-label={`Remove slab ${i + 1}`} onClick={() => setSlabs(slabs.filter(({ key }) => key !== slab.key))}><X aria-hidden className="size-5" /></Button>
            </div>
          ))}
          {slabs.length < MOST_LINES && <Button type="button" variant="outline" size="sm" onClick={() => setSlabs([...slabs, { key: (slabs.at(-1)?.key ?? -1) + 1, from: '', tax: '', extra: '' }])}><Plus aria-hidden className="size-4" />Add a slab</Button>}
        </div>
      </section>
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
    </form>
  )
}
