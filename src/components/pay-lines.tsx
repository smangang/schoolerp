'use client'
import { Plus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MOST_LINES, type PayLine } from '@/lib/payroll'

/** Rows of a name and an amount, sent as `<name>_name` and `<name>_amount`. */
export function PayLines({ name, label, lines, offered, hint }: { name: string; label: string; lines: PayLine[]; offered: string[]; hint?: string }) {
  const list = useId()
  const [rows, setRows] = useState(() => lines.map((line, key) => ({ key, ...line, amount: String(line.amount) })))
  return (
    <fieldset className="space-y-2">
      <legend className="font-semibold">{label}</legend>
      {hint && <p className="text-muted-foreground">{hint}</p>}
      <datalist id={list}>{offered.map((one) => <option key={one} value={one} />)}</datalist>
      {rows.map(({ key, name: what, amount }, i) => (
        <div key={key} className="flex gap-2">
          <Input name={`${name}_name`} defaultValue={what} list={list} maxLength={40} autoComplete="off" placeholder="What for" aria-label={`${label}, line ${i + 1}, name`} className="min-w-0 flex-1" />
          <Input name={`${name}_amount`} defaultValue={amount} inputMode="numeric" maxLength={12} autoComplete="off" placeholder="₹" aria-label={`${label}, line ${i + 1}, amount in rupees`} className="w-28 shrink-0 text-right" />
          <Button type="button" variant="ghost" aria-label={`Remove line ${i + 1}`} onClick={() => setRows(rows.filter((row) => row.key !== key))}><X aria-hidden className="size-5" /></Button>
        </div>
      ))}
      {rows.length < MOST_LINES && <Button type="button" variant="outline" size="sm" onClick={() => setRows([...rows, { key: (rows.at(-1)?.key ?? -1) + 1, name: '', amount: '' }])}><Plus aria-hidden className="size-4" />Add a line</Button>}
    </fieldset>
  )
}
